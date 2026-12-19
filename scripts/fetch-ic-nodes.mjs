// 最寄りIC計算用のIC座標一覧を本番APIから取得して public/ic-nodes.json に書き出す。
// 形式: [node_id, name, route_name, kind, lat, lon][]
import { writeFileSync } from "node:fs"

const res = await fetch("https://routesearch-gateway.musehsh9.workers.dev/v1/nodes?q=")
if (!res.ok) throw new Error(`nodes fetch failed: ${res.status}`)
const { nodes } = await res.json()
const kinds = new Set(["ic", "smart_ic", "sic", "tollgate_mainline", "mainline_tollgate"])
const seen = new Set()
const out = []
for (const n of nodes) {
  if (!kinds.has(n.kind) || n.lat == null || n.lon == null) continue
  const key = `${n.name}|${n.route_name}`
  if (seen.has(key)) continue
  seen.add(key)
  out.push([n.node_id, n.name, n.route_name, n.kind, +n.lat.toFixed(5), +n.lon.toFixed(5)])
}
writeFileSync(new URL("../public/ic-nodes.json", import.meta.url), JSON.stringify(out))
console.log(`wrote ${out.length} ICs`)
