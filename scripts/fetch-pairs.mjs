// 主要IC同士の料金を本番APIから取得して data/pairs.json に保存する。
// ゲートウェイのレート制限（60/分）を避けるため開始間隔を約1.1秒に保ちつつ、
// 応答待ちを並行化する。途中結果を逐次保存するので再実行で続きから取得できる。
import { readFileSync, writeFileSync, existsSync } from "node:fs"

const hubs = JSON.parse(readFileSync(new URL("../data/hubs.json", import.meta.url)))
const outPath = new URL("../data/pairs.json", import.meta.url)
const existing = existsSync(outPath)
  ? JSON.parse(readFileSync(outPath))
  : { fetchedAt: null, pairs: {} }
const pairs = existing.pairs
const API = "https://routesearch-gateway.musehsh9.workers.dev/v1/fare"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const jobs = []
for (const from of hubs)
  for (const to of hubs)
    if (from.slug !== to.slug && !(`${from.slug}__${to.slug}` in pairs))
      jobs.push([from, to])
const total = hubs.length * (hubs.length - 1)
let done = total - jobs.length
console.log(`start done=${done}/${total}`)

let lastStart = 0
let paceChain = Promise.resolve()
function pace() {
  paceChain = paceChain.then(async () => {
    const wait = lastStart + 1100 - Date.now()
    if (wait > 0) await sleep(wait)
    lastStart = Date.now()
  })
  return paceChain
}

function save() {
  existing.fetchedAt = new Date().toISOString()
  writeFileSync(outPath, JSON.stringify(existing))
}

async function worker() {
  while (jobs.length) {
    const [from, to] = jobs.shift()
    const key = `${from.slug}__${to.slug}`
    const q = new URLSearchParams({
      from: from.node_id,
      to: to.node_id,
      class: "ordinary",
      departure: "2026-12-21T12:00:00+09:00",
    })
    for (let attempt = 0; ; attempt++) {
      await pace()
      try {
        const res = await fetch(`${API}?${q}`, {
          headers: { "user-agent": "Mozilla/5.0 routesearch-web pair fetcher" },
        })
        if (res.status === 429) {
          console.log("429, wait 65s")
          await sleep(65000)
          continue
        }
        const data = await res.json()
        pairs[key] = res.ok
          ? {
              distance_km: data.distance_km,
              fares: data.fares,
              breakdown: data.breakdown?.map((b) => ({
                route_name: b.route_name,
                km: b.km,
              })),
              passed: data.passed?.map((p) => p.name),
              data_version: data.data_version,
            }
          : null
        break
      } catch (e) {
        if (attempt >= 3) {
          console.log("fail", key, String(e))
          break
        }
        await sleep(3000)
      }
    }
    done++
    if (done % 20 === 0) {
      save()
      console.log(`${done}/${total}`)
    }
  }
}

await Promise.all(Array.from({ length: 6 }, worker))
save()
const ok = Object.values(pairs).filter(Boolean).length
console.log(`done ${done}/${total} ok=${ok} null=${Object.keys(pairs).length - ok}`)
