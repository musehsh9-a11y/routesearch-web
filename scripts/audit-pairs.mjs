// 区間データの整合性チェック。node scripts/audit-pairs.mjs
// etcNull > 0 の場合はページ生成から除外されているか確認すること（generateStaticParams）。
import pairsData from "../data/pairs.json" with { type: "json" }

const P = pairsData.pairs
const bad = {
  etcNull: [],
  holidayNull: [],
  holidayNeMidnight: [],
  noBreakdown: [],
  distNull: [],
  asymmetric: [],
}
for (const [k, v] of Object.entries(P)) {
  if (!v) continue
  const f = v.fares
  if (f.etc == null) bad.etcNull.push(k)
  if (f.holiday == null) bad.holidayNull.push(k)
  else if (f.holiday !== f.midnight) bad.holidayNeMidnight.push(k)
  if (!v.breakdown?.length) bad.noBreakdown.push(k)
  if (v.distance_km == null) bad.distNull.push(k)
  const [a, b] = k.split("__")
  const r = P[`${b}__${a}`]
  if (r && r.fares.etc !== f.etc) bad.asymmetric.push(k)
}
console.table(
  Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, v.length])),
)
if (bad.etcNull.length > 0) process.exitCode = 1
