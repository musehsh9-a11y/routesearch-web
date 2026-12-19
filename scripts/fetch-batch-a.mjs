// IC拡張 Aクラス第1バッチ（新規12IC × 主要IC、両方向138区間）の料金取得。
// 100IC化は段階実施：一括生成せず、需要の見込める区間だけ先に公開する。
// 普通車は data/pairs.json、他車種は data/pairs-vehicles.json に追記（再実行で続きから）。
import { readFileSync, writeFileSync, existsSync } from "node:fs"

const hubs = JSON.parse(readFileSync(new URL("../data/hubs.json", import.meta.url)))
const bySlug = new Map(hubs.map((h) => [h.slug, h]))

// 新規IC → 接続先の主要IC（県またぎ・50km超・大都市圏/観光地を優先したAクラス）
const BATCH = {
  "asahikawa-takasu": ["sapporo-minami"],
  "akita-chuo": ["sendai-miyagi", "tokyo", "morioka-minami", "aomori-chuo", "niigata-chuo", "utsunomiya"],
  "yamagata-zao": ["sendai-miyagi", "tokyo", "koriyama", "niigata-chuo", "morioka-minami", "utsunomiya"],
  takasaki: ["tokyo", "nagoya", "niigata-chuo", "nagano", "maebashi", "utsunomiya", "sendai-miyagi", "yokohama-machida"],
  atsugi: ["tokyo", "nagoya", "shizuoka", "hamamatsu", "yokohama-machida", "kyoto-minami"],
  matsumoto: ["tokyo", "nagoya", "nagano", "kofu-showa", "kanazawa-nishi", "shizuoka"],
  toyama: ["kanazawa-nishi", "nagoya", "tokyo", "nagano", "niigata-chuo", "kyoto-minami"],
  fukui: ["kanazawa-nishi", "kyoto-minami", "nagoya", "higashiosaka-minami", "gifu-hashima", "tokyo"],
  otsu: ["kyoto-minami", "higashiosaka-minami", "nagoya", "kobe-nishi", "gifu-hashima", "tokyo"],
  tokushima: ["takamatsu-chuo", "matsuyama", "higashiosaka-minami", "kobe-nishi", "okayama", "kyoto-minami"],
  kochi: ["takamatsu-chuo", "matsuyama", "okayama", "higashiosaka-minami", "hiroshima", "kobe-nishi"],
  miyazaki: ["kagoshima", "kumamoto", "fukuoka", "oita", "kokura-higashi", "nagasaki"],
}

const pairsPath = new URL("../data/pairs.json", import.meta.url)
const vehiclesPath = new URL("../data/pairs-vehicles.json", import.meta.url)
const pairsData = JSON.parse(readFileSync(pairsPath))
const vehiclesData = existsSync(vehiclesPath)
  ? JSON.parse(readFileSync(vehiclesPath))
  : { fetchedAt: null, pairs: {} }

const API = "https://routesearch-gateway.musehsh9.workers.dev/v1/fare"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CLASSES = ["ordinary", "light", "medium", "large", "extra_large"]

const jobs = []
for (const [slug, dests] of Object.entries(BATCH)) {
  for (const dest of dests) {
    for (const [from, to] of [
      [slug, dest],
      [dest, slug],
    ]) {
      const key = `${from}__${to}`
      for (const cls of CLASSES) {
        if (cls === "ordinary" && key in pairsData.pairs) continue
        if (cls !== "ordinary" && vehiclesData.pairs[key]?.[cls]) continue
        jobs.push({ from: bySlug.get(from), to: bySlug.get(to), key, cls })
      }
    }
  }
}
console.log(`jobs=${jobs.length}`)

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
  pairsData.fetchedAt = new Date().toISOString()
  vehiclesData.fetchedAt = pairsData.fetchedAt
  writeFileSync(pairsPath, JSON.stringify(pairsData))
  writeFileSync(vehiclesPath, JSON.stringify(vehiclesData))
}

let done = 0
async function worker() {
  while (jobs.length) {
    const { from, to, key, cls } = jobs.shift()
    const q = new URLSearchParams({
      from: from.node_id,
      to: to.node_id,
      class: cls,
      departure: "2026-12-21T12:00:00+09:00",
    })
    for (let attempt = 0; ; attempt++) {
      await pace()
      try {
        const res = await fetch(`${API}?${q}`, {
          headers: { "user-agent": "Mozilla/5.0 routesearch-web batch fetcher" },
        })
        if (res.status === 429) {
          console.log("429, wait 65s")
          await sleep(65000)
          continue
        }
        const data = await res.json()
        if (cls === "ordinary") {
          pairsData.pairs[key] = res.ok
            ? {
                distance_km: data.distance_km,
                fares: data.fares,
                breakdown: data.breakdown?.map((b) => ({ route_name: b.route_name, km: b.km })),
                passed: data.passed?.map((p) => p.name),
                data_version: data.data_version,
              }
            : null
        } else if (res.ok) {
          vehiclesData.pairs[key] ??= {}
          vehiclesData.pairs[key][cls] = data.fares
        }
        break
      } catch (e) {
        if (attempt >= 3) {
          console.log("fail", key, cls, String(e))
          break
        }
        await sleep(3000)
      }
    }
    done++
    if (done % 20 === 0) {
      save()
      console.log(`${done}`)
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker))
save()
const ok = Object.values(pairsData.pairs).filter(Boolean).length
console.log(`done pairs_ok=${ok} pairs_total=${Object.keys(pairsData.pairs).length}`)
