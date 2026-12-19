// 実行: node --test worker/billing.test.mjs
import { test } from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"

import {
  createSessionValue,
  decideUsage,
  generateApiKey,
  jstYearMonth,
  parseSessionValue,
  planQuota,
  sha256Hex,
  verifyStripeSignature,
} from "./billing.js"

test("APIキー生成: 接頭辞と一意性", () => {
  const a = generateApiKey("test")
  const b = generateApiKey("live")
  assert.ok(a.startsWith("kr_test_"))
  assert.ok(b.startsWith("kr_live_"))
  assert.notEqual(generateApiKey("test"), a)
})

test("sha256Hex", async () => {
  assert.equal(
    await sha256Hex("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  )
})

test("上限判定", () => {
  assert.equal(planQuota("free"), 5000)
  assert.equal(planQuota("standard"), 150000)
  assert.equal(planQuota("pro"), 1000000)
  assert.deepEqual(decideUsage({ plan: "free", count: 4999, overageEnabled: false }), { allowed: true, overage: false })
  assert.deepEqual(decideUsage({ plan: "free", count: 5000, overageEnabled: true }), { allowed: false, overage: false })
  assert.deepEqual(decideUsage({ plan: "standard", count: 150000, overageEnabled: true }), { allowed: false, overage: false })
  assert.deepEqual(decideUsage({ plan: "pro", count: 1000000, overageEnabled: false }), { allowed: false, overage: false })
  assert.deepEqual(decideUsage({ plan: "pro", count: 1000000, overageEnabled: true }), { allowed: true, overage: true })
})

test("jstYearMonth はJST基準", () => {
  // 2026-12-31T16:00:00Z = JST 2027-01-01 01:00
  assert.equal(jstYearMonth(Date.UTC(2026, 11, 31, 16, 0, 0)), "202701")
  assert.equal(jstYearMonth(Date.UTC(2026, 11, 19, 15, 0, 0)), "202612")
})

test("Stripe署名検証", async () => {
  const secret = "whsec_test_dummy"
  const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" })
  const t = 1766000000
  const sig = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")
  assert.equal(await verifyStripeSignature(body, `t=${t},v1=${sig}`, secret, 300, t), true)
  // 改竄
  assert.equal(await verifyStripeSignature(body + " ", `t=${t},v1=${sig}`, secret, 300, t), false)
  // 期限切れ（許容5分超）
  assert.equal(await verifyStripeSignature(body, `t=${t},v1=${sig}`, secret, 300, t + 301), false)
  // v1複数（ローテーション時）
  assert.equal(await verifyStripeSignature(body, `t=${t},v1=${"0".repeat(64)},v1=${sig}`, secret, 300, t), true)
  // ヘッダーなし
  assert.equal(await verifyStripeSignature(body, null, secret, 300, t), false)
})

test("セッションCookie署名", async () => {
  const secret = "session-dummy"
  const value = await createSessionValue("user-1", secret, 1000)
  assert.equal(await parseSessionValue(value, secret, 1000), "user-1")
  assert.equal(await parseSessionValue(value, "wrong", 1000), null)
  assert.equal(await parseSessionValue(value.replace("user-1", "user-2"), secret, 1000), null)
  assert.equal(await parseSessionValue(value, secret, 1000 + 31 * 24 * 3600), null)
})
