import { test } from "node:test"
import assert from "node:assert/strict"
import { __restrictionsTest } from "./index.js"

const { hardViolation, applyRestrictions } = __restrictionsTest
// [route, ord, group, entry, exit, entry_dir, exit_dir, entry_etc_dir, exit_etc_dir]
const res = {
  A: ["R1", 1, null, "ok", "ok", -1, 1, null, null], // 西方面出入口のみ
  B: ["R1", 5, null, "ok", "ok", null, null, null, null],
  C: ["R2", 1, null, "ok", "ok", null, null, null, null],
  D: ["R1", 0, null, "ok", "ok", null, null, null, null],
  E: ["R1", 3, null, "etc", "ok", null, null, null, null],
  F: ["R1", 4, null, "ok", "ok", null, null, null, -1],
}

test("同一路線の方面違反は計算前に弾く", () => {
  assert.equal(hardViolation("A", "B", res), "entry_direction_not_allowed: A")
  assert.equal(hardViolation("A", "D", res), null)
})

test("路線跨ぎは passed から実方向を求めて弾く", () => {
  const data = { passed: [{ node_id: "A" }, { node_id: "B" }, { node_id: "C" }], fares: { normal: 1000, etc: 900 } }
  assert.equal(applyRestrictions(data, "A", "C", res), "entry_direction_not_allowed: A")
})

test("ETC専用入口は通常料金を抑制する（近傍補完の打ち消し）", () => {
  const data = { passed: [{ node_id: "E" }, { node_id: "B" }], fares: { normal: 1000, etc: 900 } }
  assert.equal(applyRestrictions(data, "E", "B", res), null)
  assert.equal(data.fares.normal, null)
})

test("exit_etc_dir は到着方向が一致する場合のみ抑制", () => {
  const fromB = { passed: [{ node_id: "B" }, { node_id: "F" }], fares: { normal: 1000, etc: 900 } }
  applyRestrictions(fromB, "B", "F", res) // B(5)->F(4) sign=-1 = exit_etc_dir
  assert.equal(fromB.fares.normal, null)
  const fromD = { passed: [{ node_id: "D" }, { node_id: "F" }], fares: { normal: 1000, etc: 900 } }
  applyRestrictions(fromD, "D", "F", res) // sign=+1
  assert.equal(fromD.fares.normal, 1000)
})

const { isNaminoPair, naminoLeg, isDotoForbiddenPair } = __restrictionsTest

test("波野〜一の宮は両端点の組のみローカル合成（0円・6.3km）", () => {
  assert.equal(isNaminoPair("NAKAKYUSHU-NAMINO", "NAKAKYUSHU-ICHINOMIYA"), true)
  assert.equal(isNaminoPair("NAKAKYUSHU-ICHINOMIYA", "NAKAKYUSHU-NAMINO"), true)
  assert.equal(isNaminoPair("NAKAKYUSHU-NAMINO", "NAKAKYUSHU-NAMINO"), false)
  assert.equal(isNaminoPair("NAKAKYUSHU-NAMINO", "TOMEI-01"), false)
  const leg = naminoLeg("NAKAKYUSHU-NAMINO", "NAKAKYUSHU-ICHINOMIYA")
  assert.deepEqual(leg.fares, { normal: 0, etc: 0, midnight: 0, holiday: 0 })
  assert.equal(leg.distance_km, 6.3)
  assert.equal(leg.breakdown.length, 1)
  assert.equal(leg.breakdown[0].fare_share, 0)
})

test("本別JCTハーフ: 釧路方面⇔足寄は不可、池田⇔足寄は可", () => {
  assert.equal(isDotoForbiddenPair("DOTO-12", "DOTO-13"), true)
  assert.equal(isDotoForbiddenPair("DOTO-13", "SUPP-FREE19-131"), true)
  assert.equal(isDotoForbiddenPair("SUPP-FREE19-139", "DOTO-13"), true)
  assert.equal(isDotoForbiddenPair("DOTO-11", "DOTO-13"), false)
  assert.equal(isDotoForbiddenPair("DOTO-12", "SUPP-FREE19-131"), false)
})

const { parseHarborVia, applyHarborSurcharge, matsueLeg } = __restrictionsTest

test("ハーバー加算: ランプ2つ明示で区間数×150円", () => {
  const q = new URLSearchParams()
  const two = parseHarborVia(["HARBOR-01", "HARBOR-03"], q)
  assert.deepEqual(two.harbor, { sections: 2, yen: 300 })
  assert.deepEqual(two.viaInputs, [])
  const one = parseHarborVia(["新港ランプ", "摩耶ランプ", "宝町"], q)
  assert.deepEqual(one.harbor, { sections: 1, yen: 150 })
  assert.deepEqual(one.viaInputs, ["宝町"])
  const none = parseHarborVia(["宝町"], q)
  assert.equal(none.harbor, null)
})

test("ハーバー加算: ランプ1つは400、harbor_sections明示時のみ受ける", async () => {
  const ambiguous = parseHarborVia(["HARBOR-02"], new URLSearchParams())
  assert.equal(ambiguous.error.status, 400)
  assert.equal((await ambiguous.error.json()).error.code, "harbor_sections_ambiguous")
  const explicit = parseHarborVia(["HARBOR-02"], new URLSearchParams("harbor_sections=2"))
  assert.deepEqual(explicit.harbor, { sections: 2, yen: 300 })
  const invalid = parseHarborVia(["HARBOR-02"], new URLSearchParams("harbor_sections=3"))
  assert.equal(invalid.error.status, 400)
  const dup = parseHarborVia(["HARBOR-01", "HARBOR-01"], new URLSearchParams())
  assert.equal(dup.error.status, 400)
})

test("ハーバー加算: 全料金に同額加算、nullは維持、breakdown行追加", () => {
  const body = {
    toll: { normal: null, etc: 390, midnight: 390, holiday: 390, applied: 390 },
    breakdown: [],
  }
  applyHarborSurcharge(body, { sections: 2, yen: 300 })
  assert.equal(body.toll.normal, null)
  assert.equal(body.toll.etc, 690)
  assert.equal(body.toll.applied, 690)
  assert.equal(body.toll.harbor_sections, 2)
  assert.equal(body.toll.harbor_surcharge_yen, 300)
  assert.equal(body.breakdown[0].route_id, "HARBOR_HIGHWAY")
  assert.equal(body.breakdown[0].fare_share, 300)
  assert.equal(body.breakdown[0].km, null)
})

test("松江だんだん道路: 内部区間は無料合成、津田のJCT方面は不可", async () => {
  const leg = await matsueLeg(null, "MATSUE_DANDAN-KAWATSU", "MATSUE_DANDAN-TSUDA", "ordinary", "2026-12-21T10:00:00+09:00")
  assert.equal(leg.fares.etc, 0)
  assert.equal(leg.distance_km, 4.3)
  assert.deepEqual(leg.passed.map((n) => n.node_id),
    ["MATSUE_DANDAN-KAWATSU", "MATSUE_DANDAN-NISHIO", "MATSUE_DANDAN-TSUDA"])
  const forbidden = await matsueLeg(null, "MATSUE_DANDAN-TSUDA", "TWN-OKAYAMA-05", "ordinary", "2026-12-21T10:00:00+09:00")
  assert.equal(forbidden.forbidden, true)
  const forbidden2 = await matsueLeg(null, "TWN-OKAYAMA-05", "MATSUE_DANDAN-TSUDA", "ordinary", "2026-12-21T10:00:00+09:00")
  assert.equal(forbidden2.forbidden, true)
  assert.equal(await matsueLeg(null, "SANIN-27", "TWN-OKAYAMA-05", "ordinary", "2026-12-21T10:00:00+09:00"), null)
})

const { legRouteNames, fixBreakdown, FARE_UNCONNECTED_NODES, CLOSED_NODES } =
  __restrictionsTest

test("breakdown空は passed ノードの路線名から route を組み立てる", () => {
  const meta = { routeNames: { TOMEI: "東名高速道路", MEISHIN: "名神高速道路" } }
  const restrictions = {
    "TOMEI-01": ["TOMEI"], "TOMEI-02": ["TOMEI"], "TOMEI-08": ["TOMEI"],
  }
  const leg = {
    breakdown: [],
    passed: [{ node_id: "TOMEI-01" }, { node_id: "TOMEI-02" }, { node_id: "TOMEI-08" }],
  }
  assert.deepEqual(legRouteNames(leg, meta, restrictions, null, null), ["東名高速道路"])
  // passed も無ければ from/to の route_name
  const bare = { breakdown: [], passed: [], from: { route_name: "東名高速道路" }, to: { route_name: "名神高速道路" } }
  assert.deepEqual(legRouteNames(bare, meta, restrictions, null, null),
    ["東名高速道路", "名神高速道路"])
  // breakdown がある場合は従来どおりその連結（passed は見ない）
  const withBd = {
    breakdown: [{ route_name: "東名高速道路" }, { route_name: "東名高速道路" }, { route_name: "名神高速道路" }],
    passed: [{ node_id: "TOMEI-01" }],
  }
  assert.deepEqual(legRouteNames(withBd, meta, restrictions, null, null),
    ["東名高速道路", "名神高速道路"])
})

test("fixBreakdown: km=0かつfare>0はnull、内部ID・空のroute_nameは路線名表で置換", () => {
  const meta = { routeNames: { KINKI: "近畿自動車道" } }
  const rows = fixBreakdown([
    { route_id: "KINKI", route_name: "KINKI", km: 6.8, fare_share: 760 },
    { route_id: "KINKI", route_name: "", km: 0, fare_share: 710 },
    { route_id: "X", route_name: "無料区間", km: 0, fare_share: 0 },
  ], meta)
  assert.equal(rows[0].route_name, "近畿自動車道")
  assert.equal(rows[0].km, 6.8)
  assert.equal(rows[1].route_name, "近畿自動車道")
  assert.equal(rows[1].km, null)
  assert.equal(rows[2].km, 0)
})

test("除外リストのノードは ic-nodes.json 候補に居ない（.63全数走査分含む）", async () => {
  const { readFileSync } = await import("node:fs")
  const ic = JSON.parse(readFileSync(new URL("../public/ic-nodes.json", import.meta.url), "utf8"))
  const icIds = new Set(ic.map((r) => r[0]))
  for (const n of [...FARE_UNCONNECTED_NODES, ...CLOSED_NODES]) {
    assert.equal(icIds.has(n.node_id), false, n.node_id)
  }
  for (const id of ["SAKAI_SENBOKU-01", "SAKAI_SENBOKU-05", "KAWAHIRA-03", "KAWAHIRA-04"]) {
    assert.ok(FARE_UNCONNECTED_NODES.some((n) => n.node_id === id), id)
  }
  // 波野〜一の宮はローカル合成があるため候補に残る
  assert.ok(icIds.has("NAKAKYUSHU-NAMINO") && icIds.has("NAKAKYUSHU-ICHINOMIYA"))
})

test("segment-distances.json は .63 全出現区間で KINKI-04→KINKI-08 を引ける", async () => {
  const { readFileSync } = await import("node:fs")
  const seg = JSON.parse(readFileSync(
    new URL("../public/segment-distances.json", import.meta.url), "utf8"))
  assert.equal(seg.dataVersion, "2026-12-21.63")
  const idx = new Map(seg.nodes.map((id, i) => [id, i]))
  const get = (a, b) => seg.adj[idx.get(a)]?.find(([j]) => j === idx.get(b))?.[1]
  assert.equal(get("KINKI-04", "KINKI-08"), 68) // 6.8km（宝来→東大阪北の欠落区間）
  assert.equal(get("DAINI_HANNA-05", "HSN-137"), 134)
  assert.equal(get("KINKI-08", "HSN-072"), undefined) // 引けない区間は無いまま（null維持）
})
