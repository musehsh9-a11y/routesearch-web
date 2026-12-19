// 実行: node --test worker/billing.integration.test.mjs
// D1をnode:sqliteで模して、認証→キー発行→上限→Webhookの流れを検証する。
import { test } from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { readFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"

import {
  authenticateApiKey,
  handleRequestLink,
  handleStripeWebhook,
  handleVerify,
  recordUsage,
  sha256Hex,
} from "./billing.js"

function mockD1() {
  const db = new DatabaseSync(":memory:")
  db.exec(readFileSync(new URL("../migrations/0001_billing.sql", import.meta.url), "utf8"))
  return {
    raw: db,
    prepare(sql) {
      const stmt = db.prepare(sql)
      return {
        bind(...args) {
          return {
            async first() {
              return stmt.get(...args) ?? null
            },
            async run() {
              stmt.run(...args)
              return { success: true }
            },
            async all() {
              return { results: stmt.all(...args) }
            },
          }
        },
      }
    },
  }
}

function makeEnv() {
  return {
    DB: mockD1(),
    STRIPE_MODE: "test",
    STRIPE_SECRET_KEY: "sk_test_dummy",
    STRIPE_WEBHOOK_SECRET: "whsec_test_dummy",
    SESSION_SECRET: "session-dummy",
    STRIPE_PRICE_STANDARD: "price_standard",
    STRIPE_PRICE_PRO: "price_pro",
  }
}

test("マジックリンク→Freeキー発行→認証→利用量カウント", async () => {
  const env = makeEnv()
  const url = new URL("https://kosoku-ryokin.com/api/auth/request-link")
  const res = await handleRequestLink(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.1" },
      body: JSON.stringify({ email: "dev@example.com" }),
    }),
    env,
    url,
  )
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.ok, true)
  assert.ok(!JSON.stringify(body).includes("token")) // トークンを漏らさない

  // テスト用に既知トークンのリンクを直接入れる
  const token = "known-test-token"
  env.DB.raw
    .prepare(
      "INSERT INTO magic_links (id, token_hash, email, ip, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)",
    )
    .run("ml1", await sha256Hex(token), "dev@example.com", "203.0.113.1", Math.floor(Date.now() / 1000) + 600, Math.floor(Date.now() / 1000))

  const verifyUrl = new URL(`https://kosoku-ryokin.com/api/auth/verify?token=${token}`)
  const verifyRes = await handleVerify(new Request(verifyUrl), env, verifyUrl)
  const html = await verifyRes.text()
  const keyMatch = html.match(/kr_test_[A-Za-z0-9_-]+/)
  assert.ok(keyMatch, "キーが表示される")
  assert.ok(verifyRes.headers.get("set-cookie")?.includes("kr_session="))

  // 同じリンクの再利用は不可
  const reuse = await handleVerify(new Request(verifyUrl), env, verifyUrl)
  assert.ok((await reuse.text()).includes("無効"))

  const authReq = new Request("https://kosoku-ryokin.com/api/v1/fare", {
    headers: { authorization: `Bearer ${keyMatch[0]}` },
  })
  const auth = await authenticateApiKey(authReq, env)
  assert.ok(!auth.error)
  assert.equal(auth.key.plan, "free")
  await recordUsage(env, auth)
  const usage = env.DB.raw.prepare("SELECT count FROM usage_monthly").get()
  assert.equal(usage.count, 1)

  // 不正キー
  const bad = await authenticateApiKey(
    new Request("https://kosoku-ryokin.com/api/v1/fare", {
      headers: { authorization: "Bearer kr_test_invalid" },
    }),
    env,
  )
  assert.equal(bad.error.status, 401)
})

test("Webhook: checkout完了で昇格、重複は無視、解約でFree降格", async () => {
  const env = makeEnv()
  // ユーザーとFreeキーを用意
  env.DB.raw.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'dev@example.com', 0)").run()
  env.DB.raw
    .prepare(
      "INSERT INTO api_keys (id, user_id, key_hash, key_prefix, plan, status, overage_enabled, created_at) VALUES ('k1', 'u1', 'hash', 'kr_test_x', 'free', 'active', 0, 0)",
    )
    .run()

  async function sendWebhook(event) {
    const body = JSON.stringify(event)
    const t = Math.floor(Date.now() / 1000)
    const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${t}.${body}`).digest("hex")
    return handleStripeWebhook(
      new Request("https://kosoku-ryokin.com/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": `t=${t},v1=${sig}` },
        body,
      }),
      env,
    )
  }

  const completed = {
    id: "evt_1",
    type: "checkout.session.completed",
    data: {
      object: {
        customer: "cus_1",
        subscription: "sub_1",
        client_reference_id: "u1",
        metadata: { user_id: "u1", plan: "pro" },
      },
    },
  }
  assert.equal((await sendWebhook(completed)).status, 200)
  let key = env.DB.raw.prepare("SELECT plan FROM api_keys WHERE id = 'k1'").get()
  assert.equal(key.plan, "pro")
  const user = env.DB.raw.prepare("SELECT stripe_customer_id FROM users WHERE id = 'u1'").get()
  assert.equal(user.stripe_customer_id, "cus_1")

  // 重複イベント
  const dup = await sendWebhook(completed)
  assert.equal((await dup.json()).duplicate, true)

  // 署名不正
  const badRes = await handleStripeWebhook(
    new Request("https://kosoku-ryokin.com/api/stripe/webhook", {
      method: "POST",
      headers: { "stripe-signature": "t=1,v1=deadbeef" },
      body: JSON.stringify(completed),
    }),
    env,
  )
  assert.equal(badRes.status, 400)

  // 解約でFreeへ
  const deleted = {
    id: "evt_2",
    type: "customer.subscription.deleted",
    data: {
      object: {
        id: "sub_1",
        status: "canceled",
        metadata: { user_id: "u1", plan: "pro" },
        items: { data: [{ price: { id: "price_pro" } }] },
      },
    },
  }
  assert.equal((await sendWebhook(deleted)).status, 200)
  key = env.DB.raw.prepare("SELECT plan FROM api_keys WHERE id = 'k1'").get()
  assert.equal(key.plan, "free")
})
