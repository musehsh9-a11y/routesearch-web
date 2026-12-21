// R2の事前計算シャード（読み取り専用）から静的ページ用データを生成する。
// 既存 data/pairs.json にある区間キーだけを更新し、ページ数は増やさない。
// 使い方:
//   node --experimental-strip-types scripts/gen-pairs-from-shards.ts
//   SHARD_LOCAL_DIR=<dir> node ... （ローカルの meta.bin / shard-*.bin で検証）
// R2への書き込み・削除は一切しない（wrangler r2 object get のみ）。
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { decodeMeta, decodeRecord, decodeShardHeader } from "./shard-codec.ts"

const BUCKET = "routesearch-fares"
const CLASSES = ["light", "ordinary", "medium", "large", "extra_large"] as const

type Hub = { slug: string; node_id: string }
const hubs = JSON.parse(fs.readFileSync("data/hubs.json", "utf8")) as Hub[]
const existing = JSON.parse(fs.readFileSync("data/pairs.json", "utf8")) as {
  fetchedAt: string
  pairs: Record<string, unknown>
}
const keys = Object.keys(existing.pairs)

function r2Get(key: string, dest: string) {
  execFileSync(
    "npx",
    ["wrangler", "r2", "object", "get", `${BUCKET}/${key}`, "--file", dest, "--remote"],
    { stdio: "inherit" },
  )
}

async function currentDataVersion(): Promise<string> {
  const res = await fetch(
    "https://routesearch-gateway.musehsh9.workers.dev/v1/fare?from=TOMEI-01&to=TOMEI-30&class=ordinary&departure=2026-12-21T12:00:00%2B09:00",
    { headers: { "user-agent": "Mozilla/5.0 routesearch-web shard reader" } },
  )
  if (!res.ok) throw new Error(`gateway fare ${res.status}`)
  const data = (await res.json()) as { data_version?: string }
  if (!data.data_version) throw new Error("data_version missing")
  return data.data_version
}

function findLocal(dir: string, name: string): string | null {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      const hit = findLocal(p, name)
      if (hit) return hit
    } else if (e.name === name) return p
  }
  return null
}

const localDir = process.env.SHARD_LOCAL_DIR
let metaBuf: Buffer
let dataVersion: string
const shardBuf = new Map<number, Buffer>()

if (localDir) {
  const metaPath = findLocal(localDir, "meta.bin")
  if (!metaPath) throw new Error("meta.bin not found")
  metaBuf = fs.readFileSync(metaPath)
  dataVersion = decodeMeta(new Uint8Array(metaBuf)).dataVersion
} else {
  dataVersion = await currentDataVersion()
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shards-"))
  const metaPath = path.join(tmp, "meta.bin")
  r2Get(`precompute/${dataVersion}/meta.bin`, metaPath)
  metaBuf = fs.readFileSync(metaPath)
  // 起点シャードは meta を読んでから必要な分だけ取得する
  process.env.SHARD_TMP = tmp
}

const meta = decodeMeta(new Uint8Array(metaBuf))
if (meta.dataVersion !== dataVersion)
  throw new Error(`meta version ${meta.dataVersion} != ${dataVersion}`)
console.log(`data_version=${dataVersion} nodes=${meta.nodes.length} keys=${keys.length}`)

const hubBySlug = new Map(hubs.map((h) => [h.slug, h]))
const originSlugs = [...new Set(keys.map((k) => k.split("__")[0]))]

for (const slug of originSlugs) {
  const hub = hubBySlug.get(slug)
  if (!hub) throw new Error(`hub not found: ${slug}`)
  const idx = meta.nodeIndex.get(hub.node_id)
  if (idx === undefined) throw new Error(`node not in meta: ${hub.node_id}`)
  let buf: Buffer
  if (localDir) {
    const p =
      findLocal(localDir, `shard-${String(idx).padStart(5, "0")}.bin`) ??
      findLocal(localDir, `shard-${idx}.bin`)
    if (!p) throw new Error(`local shard missing origin ${idx}`)
    buf = fs.readFileSync(p)
  } else {
    const dest = path.join(process.env.SHARD_TMP!, `shard-${idx}.bin`)
    r2Get(`precompute/${dataVersion}/shard/${idx}.bin`, dest)
    buf = fs.readFileSync(dest)
  }
  shardBuf.set(idx, buf)
}

const pairs: Record<string, unknown> = {}
const vehicles: Record<string, unknown> = {}
let ok = 0
for (const key of keys) {
  const [fromSlug, toSlug] = key.split("__")
  const from = hubBySlug.get(fromSlug)!
  const to = hubBySlug.get(toSlug)!
  const oi = meta.nodeIndex.get(from.node_id)!
  const di = meta.nodeIndex.get(to.node_id)
  if (di === undefined) {
    pairs[key] = null
    continue
  }
  const buf = new Uint8Array(shardBuf.get(oi)!)
  const header = decodeShardHeader(buf)
  const results = decodeRecord(meta, buf, header.offsets[di], from.node_id, to.node_id)
  const ordinary = results[1]
  if (!ordinary.ok) {
    pairs[key] = null
    continue
  }
  ok++
  // シャード生値ではETC専用IC絡みで通常料金がnullになる。ゲートウェイの
  // 通常料金補完で埋まっていた既存値は、ETC料金が同じ間は保持する。
  const prev = existing.pairs[key] as
    | { fares?: { normal: number | null; etc: number | null } }
    | null
  const fares = { ...ordinary.fares }
  if (fares.normal === null && prev?.fares?.normal != null && prev.fares.etc === fares.etc)
    fares.normal = prev.fares.normal
  pairs[key] = {
    distance_km: ordinary.distance_km,
    fares,
    breakdown: ordinary.breakdown.map((b) => ({ route_id: b.route_id, route_name: b.route_name, km: b.km, fare_share: b.fare_share })),
    passed: ordinary.passed.map((p) => ({ node_id: p.node_id, name: p.name })),
    data_version: dataVersion,
  }
  const v: Record<string, unknown> = {}
  CLASSES.forEach((cls, i) => {
    if (cls === "ordinary") return
    const r = results[i]
    if (r.ok) v[cls] = r.fares
  })
  if (Object.keys(v).length) vehicles[key] = v
}

const prevOk = Object.values(existing.pairs).filter(Boolean).length
if (ok < prevOk - 10)
  throw new Error(`ok pairs dropped ${prevOk} -> ${ok}; aborting sync (shard regression?)`)

const fetchedAt = new Date().toISOString()
fs.writeFileSync("data/pairs.json", JSON.stringify({ fetchedAt, pairs }))
fs.writeFileSync("data/pairs-vehicles.json", JSON.stringify({ fetchedAt, pairs: vehicles }))
console.log(`generated ok=${ok}/${keys.length} vehicles=${Object.keys(vehicles).length}`)
const nullKeys = keys.filter((k) => pairs[k] === null)
if (nullKeys.length) console.log(`null keys (${nullKeys.length}): ${nullKeys.join(",")}`)
