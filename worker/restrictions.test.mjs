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
