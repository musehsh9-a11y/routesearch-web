// 高速料金API販売基盤: マジックリンク認証 / APIキー / Stripe Checkout・Webhook・Portal
//
// 必要な環境変数（シークレットは wrangler secret put、値はコードに書かない）:
//   STRIPE_SECRET_KEY      Stripeシークレットキー（テスト: sk_test_...）
//   STRIPE_WEBHOOK_SECRET  Webhook署名シークレット（whsec_...）
//   SESSION_SECRET         セッションCookie署名用ランダム文字列
//   STRIPE_PRICE_STANDARD  StandardのPrice ID
//   STRIPE_PRICE_PRO       ProのPrice ID
//   STRIPE_MODE            "test"（既定）| "live"。キー接頭辞 kr_test_ / kr_live_ の切替
//   RESEND_API_KEY         任意。設定時のみマジックリンクをメール送信する
//   MAIL_FROM              任意。送信元アドレス（RESEND_API_KEYとセット）
// 必要なバインディング:
//   DB  D1（migrations/0001_billing.sql）
//
// 既存の公開エンドポイント（/api/fare プレイグラウンド・計算機、/api/nodes、/api/geocode）は
// このモジュールを通らない。キー必須の有料APIは /api/v1/* に分離してある。

export const PLANS = {
  free: { quota: 5000, ratePerMinute: 60 },
  standard: { quota: 150000, ratePerMinute: 600 },
  pro: { quota: 1000000, ratePerMinute: 2000 },
}

const MAGIC_LINK_TTL_SEC = 30 * 60
const SESSION_TTL_SEC = 30 * 24 * 3600
const SESSION_COOKIE = "kr_session"

// ---------- 純粋ヘルパー（単体テスト対象） ----------

export function planQuota(plan) {
  return PLANS[plan]?.quota ?? PLANS.free.quota
}

// 月間利用量の判定。count は今月すでに使った回数。
// 戻り値: { allowed, overage } overage=true は上限超過だがPro超過有効で継続可。
export function decideUsage({ plan, count, overageEnabled }) {
  if (count < planQuota(plan)) return { allowed: true, overage: false }
  if (plan === "pro" && overageEnabled) return { allowed: true, overage: true }
  return { allowed: false, overage: false }
}

// JST基準の yyyymm
export function jstYearMonth(nowMs = Date.now()) {
  const jst = new Date(nowMs + 9 * 3600 * 1000)
  return `${jst.getUTCFullYear()}${String(jst.getUTCMonth() + 1).padStart(2, "0")}`
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

function base64Url(bytes) {
  let bin = ""
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export function randomToken(bytes = 32) {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)))
}

export function generateApiKey(mode) {
  const prefix = mode === "live" ? "kr_live_" : "kr_test_"
  return prefix + randomToken(24)
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

export function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// Stripe Webhook署名検証（Stripe-Signature: t=<unix>,v1=<hex>）
// 署名対象は "<t>.<raw body>" のHMAC-SHA256。時刻許容は既定5分。
export async function verifyStripeSignature(rawBody, signatureHeader, secret, toleranceSec = 300, nowSec = Math.floor(Date.now() / 1000)) {
  if (!signatureHeader || !secret) return false
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((p) => {
      const i = p.indexOf("=")
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()]
    }),
  )
  const t = Number(parts.t)
  if (!Number.isFinite(t) || Math.abs(nowSec - t) > toleranceSec) return false
  const expected = await hmacHex(secret, `${parts.t}.${rawBody}`)
  // v1 が複数ある場合はカンマ区切りで並ぶため、ヘッダー全体から候補を拾う
  const candidates = signatureHeader
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3))
  return candidates.some((c) => timingSafeEqual(c, expected))
}

// セッションCookie: "<userId>.<exp>.<hmac>"
export async function createSessionValue(userId, secret, nowSec = Math.floor(Date.now() / 1000)) {
  const exp = nowSec + SESSION_TTL_SEC
  const payload = `${userId}.${exp}`
  return `${payload}.${await hmacHex(secret, payload)}`
}

export async function parseSessionValue(value, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (!value || !secret) return null
  const parts = value.split(".")
  if (parts.length !== 3) return null
  const [userId, expRaw, sig] = parts
  if (Number(expRaw) < nowSec) return null
  const expected = await hmacHex(secret, `${userId}.${expRaw}`)
  return timingSafeEqual(sig, expected) ? userId : null
}

// ---------- 共通 ----------

function jsonError(status, code, message, extra = {}) {
  return Response.json({ error: { code, message, ...extra } }, { status })
}

function nowSec() {
  return Math.floor(Date.now() / 1000)
}

function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254
}

async function readJson(request) {
  try {
    return await request.json()
  } catch {
    return null
  }
}

function dbUnavailable(env) {
  return !env.DB
}

// ---------- メール送信（分離。未接続時はログのみでトークンは出さない） ----------

export async function sendMagicLinkEmail(env, email, link) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    // TODO: メール送信基盤（Resend等）を接続したらここで送る。
    // 未接続の間はリンクをログにもレスポンスにも出さない（漏洩防止）。
    console.log(`magic link requested for ${email} (mail sender not configured)`)
    return { sent: false }
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [email],
      subject: "高速料金API ログインリンク",
      text: `以下のリンクを開くとAPIキーを発行できます（30分間有効）。\n\n${link}\n\n心当たりがない場合は無視してください。`,
    }),
  })
  return { sent: res.ok }
}

// ---------- ユーザー / キー ----------

async function getOrCreateUser(env, email) {
  const existing = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first()
  if (existing) return existing
  const user = { id: crypto.randomUUID(), email, stripe_customer_id: null, created_at: nowSec() }
  await env.DB.prepare(
    "INSERT INTO users (id, email, stripe_customer_id, created_at) VALUES (?, ?, NULL, ?)",
  ).bind(user.id, email, user.created_at).run()
  return user
}

async function issueApiKey(env, userId, plan = "free") {
  const plain = generateApiKey(env.STRIPE_MODE)
  const key = {
    id: crypto.randomUUID(),
    user_id: userId,
    key_hash: await sha256Hex(plain),
    key_prefix: plain.slice(0, 12),
    plan,
    status: "active",
    overage_enabled: 0,
    created_at: nowSec(),
  }
  await env.DB.prepare(
    `INSERT INTO api_keys (id, user_id, key_hash, key_prefix, plan, status, overage_enabled, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(key.id, key.user_id, key.key_hash, key.key_prefix, key.plan, key.status, key.overage_enabled, key.created_at).run()
  return { plain, key }
}

async function activeKeyForUser(env, userId) {
  return env.DB.prepare(
    "SELECT * FROM api_keys WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1",
  ).bind(userId).first()
}

// ---------- Stripe API（fetch直叩き、form-encoded） ----------

function formEncode(obj, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v == null) continue
    const key = prefix ? `${prefix}[${k}]` : k
    if (Array.isArray(v)) {
      v.forEach((item, i) => {
        if (item && typeof item === "object") formEncode(item, `${key}[${i}]`, out)
        else out.append(`${key}[${i}]`, String(item))
      })
    } else if (typeof v === "object") {
      formEncode(v, key, out)
    } else {
      out.append(key, String(v))
    }
  }
  return out
}

export async function stripeRequest(env, method, path, params = {}, idempotencyKey = null) {
  const headers = {
    authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
    "content-type": "application/x-www-form-urlencoded",
  }
  if (idempotencyKey) headers["idempotency-key"] = idempotencyKey
  const res = await fetch(`https://api.stripe.com${path}`, {
    method,
    headers,
    body: method === "GET" ? undefined : formEncode(params).toString(),
  })
  const data = await res.json().catch(() => null)
  return { status: res.status, ok: res.ok, data }
}

// TODO: Pro超過分のStripe Billing Meter送信。
// メーター作成と従量Price（0.01円/回、unit_amount_decimal）を作ったら、
// 月次集計（usage_monthly.overage_count）を meter event として送る。
// 現時点では超過分はD1に記録するだけ。
export async function reportOverageToStripeMeter(env, user, overageCount) {
  console.log(`overage recorded (meter not configured): user=${user.id} count=${overageCount}`)
  return { reported: false }
}

// ---------- エンドポイント ----------

// POST /api/auth/request-link {email}
export async function handleRequestLink(request, env, url) {
  if (dbUnavailable(env)) return jsonError(503, "not_configured", "申込基盤は準備中です")
  const body = await readJson(request)
  const email = (body?.email ?? "").trim().toLowerCase()
  if (!isValidEmail(email)) return jsonError(400, "invalid_email", "メールアドレスが不正です")
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown"
  const since = nowSec() - 3600
  const [byEmail, byIp] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS c FROM magic_links WHERE email = ? AND created_at > ?").bind(email, since).first(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM magic_links WHERE ip = ? AND created_at > ?").bind(ip, since).first(),
  ])
  if (byEmail.c >= 5 || byIp.c >= 20) {
    return jsonError(429, "rate_limited", "送信回数が上限に達しました。時間をおいてお試しください")
  }
  const token = randomToken(32)
  await env.DB.prepare(
    `INSERT INTO magic_links (id, token_hash, email, ip, expires_at, used_at, created_at)
     VALUES (?, ?, ?, ?, ?, NULL, ?)`,
  ).bind(crypto.randomUUID(), await sha256Hex(token), email, ip, nowSec() + MAGIC_LINK_TTL_SEC, nowSec()).run()
  const link = `${url.origin}/api/auth/verify?token=${encodeURIComponent(token)}`
  await sendMagicLinkEmail(env, email, link)
  // メール列挙対策: 登録有無によらず同じ応答
  return Response.json({ ok: true, message: "ログインリンクをメールで送信しました" })
}

function htmlPage(title, bodyHtml) {
  return new Response(
    `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="font-family:sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#0f2a52">${bodyHtml}</body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  )
}

async function sessionCookieHeader(env, userId) {
  if (!env.SESSION_SECRET) return null
  const value = await createSessionValue(userId, env.SESSION_SECRET)
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL_SEC}`
}

async function sessionUserId(request, env) {
  const cookie = request.headers.get("cookie") ?? ""
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`))
  if (!match) return null
  return parseSessionValue(decodeURIComponent(match[1]), env.SESSION_SECRET)
}

// GET /api/auth/verify?token=
export async function handleVerify(request, env, url) {
  if (dbUnavailable(env)) return jsonError(503, "not_configured", "申込基盤は準備中です")
  const token = url.searchParams.get("token") ?? ""
  if (!token) return htmlPage("リンクが不正です", "<h1>リンクが不正です</h1>")
  const row = await env.DB.prepare("SELECT * FROM magic_links WHERE token_hash = ?")
    .bind(await sha256Hex(token)).first()
  if (!row || row.used_at || row.expires_at < nowSec()) {
    return htmlPage("リンクが無効です", "<h1>リンクが無効か期限切れです</h1><p>販売ページからもう一度お申し込みください。</p>")
  }
  await env.DB.prepare("UPDATE magic_links SET used_at = ? WHERE id = ?").bind(nowSec(), row.id).run()
  const user = await getOrCreateUser(env, row.email)
  const cookie = await sessionCookieHeader(env, user.id)

  const existing = await activeKeyForUser(env, user.id)
  let bodyHtml
  if (existing) {
    bodyHtml = `<h1>ログインしました</h1>
      <p>有効なAPIキー（${existing.key_prefix}…、${existing.plan}プラン）が既にあります。平文は再表示できません。</p>
      <p>紛失した場合は再発行できます（旧キーは無効になります）。</p>
      <button id="reissue">APIキーを再発行する</button>
      <pre id="out"></pre>
      <script>
        document.getElementById('reissue').onclick = async () => {
          const res = await fetch('/api/auth/reissue', { method: 'POST' });
          const data = await res.json();
          document.getElementById('out').textContent = data.api_key || JSON.stringify(data);
        };
      </script>`
  } else {
    const { plain } = await issueApiKey(env, user.id, "free")
    bodyHtml = `<h1>APIキーを発行しました</h1>
      <p>Freeプラン（5,000回/月）のキーです。この画面でしか表示されません。安全な場所に保存してください。</p>
      <pre style="background:#0f2a52;color:#fff;padding:16px;border-radius:8px;overflow-x:auto">${plain}</pre>
      <p>使い方: <a href="/developers/docs/">APIドキュメント</a></p>`
  }
  const res = htmlPage("高速料金API", bodyHtml)
  if (cookie) res.headers.append("set-cookie", cookie)
  return res
}

// POST /api/auth/reissue（セッション必須）: 旧キーをrevokeして新キー発行
export async function handleReissue(request, env) {
  if (dbUnavailable(env)) return jsonError(503, "not_configured", "申込基盤は準備中です")
  const userId = await sessionUserId(request, env)
  if (!userId) return jsonError(401, "unauthorized", "ログインが必要です")
  const existing = await activeKeyForUser(env, userId)
  const plan = existing?.plan ?? "free"
  if (existing) {
    await env.DB.prepare("UPDATE api_keys SET status = 'revoked' WHERE id = ?").bind(existing.id).run()
  }
  const { plain, key } = await issueApiKey(env, userId, plan)
  if (existing?.overage_enabled) {
    await env.DB.prepare("UPDATE api_keys SET overage_enabled = 1 WHERE id = ?").bind(key.id).run()
  }
  return Response.json({ api_key: plain, plan })
}

// POST /api/checkout {plan: "standard"|"pro", email}
export async function handleCheckout(request, env, url) {
  if (dbUnavailable(env)) return jsonError(503, "not_configured", "申込基盤は準備中です")
  if (!env.STRIPE_SECRET_KEY) return jsonError(503, "not_configured", "決済は準備中です")
  const body = await readJson(request)
  const plan = body?.plan
  const email = (body?.email ?? "").trim().toLowerCase()
  if (plan !== "standard" && plan !== "pro") return jsonError(400, "invalid_plan", "プランが不正です")
  if (!isValidEmail(email)) return jsonError(400, "invalid_email", "メールアドレスが不正です")
  const priceId = plan === "standard" ? env.STRIPE_PRICE_STANDARD : env.STRIPE_PRICE_PRO
  if (!priceId) return jsonError(503, "not_configured", "決済は準備中です")

  const user = await getOrCreateUser(env, email)
  const activeSub = await env.DB.prepare(
    "SELECT stripe_subscription_id FROM subscriptions WHERE user_id = ? AND status IN ('active', 'trialing', 'past_due') LIMIT 1",
  ).bind(user.id).first()
  if (activeSub) {
    return jsonError(409, "already_subscribed", "既に有料プランを契約中です。プラン変更は管理ページから行ってください")
  }
  const params = {
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${url.origin}/developers/?checkout=success`,
    cancel_url: `${url.origin}/developers/?checkout=cancel`,
    client_reference_id: user.id,
    metadata: { user_id: user.id, plan },
    subscription_data: { metadata: { user_id: user.id, plan } },
    managed_payments: { enabled: false },
  }
  if (user.stripe_customer_id) params.customer = user.stripe_customer_id
  else params.customer_email = email

  const { ok, data } = await stripeRequest(
    env, "POST", "/v1/checkout/sessions", params, `checkout-${user.id}-${plan}-${crypto.randomUUID()}`,
  )
  if (!ok || !data?.url) {
    console.log("checkout session failed", JSON.stringify(data?.error ?? {}))
    return jsonError(502, "stripe_error", "決済ページの作成に失敗しました")
  }
  return Response.json({ url: data.url })
}

// POST /api/portal（セッション必須）: Customer Portalセッション作成
export async function handlePortal(request, env, url) {
  if (dbUnavailable(env)) return jsonError(503, "not_configured", "申込基盤は準備中です")
  if (!env.STRIPE_SECRET_KEY) return jsonError(503, "not_configured", "決済は準備中です")
  // 本人確認はマジックリンク検証済みセッションCookieで行う。
  // 未完: セッション失効時の再ログイン導線UI、Portal設定（解約・プラン変更可否）は
  // Stripeダッシュボード側で有効化が必要（STRIPE_SETUP.md参照）。
  const userId = await sessionUserId(request, env)
  if (!userId) return jsonError(401, "unauthorized", "ログインが必要です")
  const user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first()
  if (!user?.stripe_customer_id) return jsonError(404, "no_customer", "有料プランの契約がありません")
  const { ok, data } = await stripeRequest(env, "POST", "/v1/billing_portal/sessions", {
    customer: user.stripe_customer_id,
    return_url: `${url.origin}/developers/`,
  })
  if (!ok || !data?.url) return jsonError(502, "stripe_error", "管理ページの作成に失敗しました")
  return Response.json({ url: data.url })
}

// ---------- Webhook ----------

function planFromPriceId(env, priceId) {
  if (priceId && priceId === env.STRIPE_PRICE_STANDARD) return "standard"
  if (priceId && priceId === env.STRIPE_PRICE_PRO) return "pro"
  return null
}

async function applySubscriptionState(env, { userId, subscriptionId, plan, status, periodEnd }) {
  await env.DB.prepare(
    `INSERT INTO subscriptions (stripe_subscription_id, user_id, plan, status, current_period_end, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(stripe_subscription_id) DO UPDATE SET
       plan = excluded.plan, status = excluded.status,
       current_period_end = excluded.current_period_end, updated_at = excluded.updated_at`,
  ).bind(subscriptionId, userId, plan, status, periodEnd ?? null, nowSec()).run()

  const key = await activeKeyForUser(env, userId)
  if (!key) return // キー未発行なら次回マジックリンク検証時に発行され、ここでは何もしない
  if (status === "active" || status === "trialing" || status === "past_due") {
    // past_due はStripeのリトライ期間中としてアクセス維持。最終的に解約されれば deleted で降格。
    await env.DB.prepare("UPDATE api_keys SET plan = ?, status = 'active' WHERE id = ?")
      .bind(plan, key.id).run()
  } else {
    // canceled / unpaid / incomplete_expired 等はFreeへ降格（キー自体は残す）
    await env.DB.prepare("UPDATE api_keys SET plan = 'free', overage_enabled = 0 WHERE id = ?")
      .bind(key.id).run()
  }
}

// POST /api/stripe/webhook
export async function handleStripeWebhook(request, env) {
  if (dbUnavailable(env)) return jsonError(503, "not_configured", "not configured")
  const rawBody = await request.text()
  const valid = await verifyStripeSignature(
    rawBody, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET,
  )
  if (!valid) return jsonError(400, "invalid_signature", "署名検証に失敗しました")
  let event
  try {
    event = JSON.parse(rawBody)
  } catch {
    return jsonError(400, "invalid_json", "JSONが不正です")
  }
  const seen = await env.DB.prepare("SELECT event_id FROM webhook_events WHERE event_id = ?")
    .bind(event.id).first()
  if (seen) return Response.json({ received: true, duplicate: true })

  const obj = event.data?.object ?? {}
  try {
    if (event.type === "checkout.session.completed") {
      const userId = obj.metadata?.user_id ?? obj.client_reference_id
      const plan = obj.metadata?.plan
      if (userId && plan && obj.subscription) {
        if (obj.customer) {
          await env.DB.prepare("UPDATE users SET stripe_customer_id = ? WHERE id = ?")
            .bind(obj.customer, userId).run()
        }
        await applySubscriptionState(env, {
          userId, subscriptionId: obj.subscription, plan, status: "active", periodEnd: null,
        })
      }
    } else if (
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const userId = obj.metadata?.user_id
      const priceId = obj.items?.data?.[0]?.price?.id
      const plan = planFromPriceId(env, priceId) ?? obj.metadata?.plan ?? "free"
      const status = event.type.endsWith("deleted") ? "canceled" : obj.status
      if (userId) {
        await applySubscriptionState(env, {
          userId,
          subscriptionId: obj.id,
          plan,
          status,
          periodEnd: obj.current_period_end ?? obj.items?.data?.[0]?.current_period_end ?? null,
        })
      }
    } else if (event.type === "invoice.payment_failed") {
      const subscriptionId = obj.subscription ?? obj.parent?.subscription_details?.subscription
      if (subscriptionId) {
        await env.DB.prepare(
          "UPDATE subscriptions SET status = 'past_due', updated_at = ? WHERE stripe_subscription_id = ?",
        ).bind(nowSec(), subscriptionId).run()
      }
      // アクセス停止はしない（Stripe自動リカバリのリトライ期間中）。
      // 最終失敗時は subscription.deleted / unpaid 側でFreeへ降格する。
    }
  } catch (e) {
    console.log("webhook processing failed", event.type, e?.message)
    return jsonError(500, "processing_failed", "処理に失敗しました") // Stripeに再送させる
  }

  await env.DB.prepare(
    "INSERT OR IGNORE INTO webhook_events (event_id, type, processed_at) VALUES (?, ?, ?)",
  ).bind(event.id, event.type, nowSec()).run()
  return Response.json({ received: true })
}

// ---------- APIキー認証 + 利用量 ----------

// Bearerキーを検証し、上限・レート制限を判定する。
// 戻り値: { key, overage } または { error: Response }
export async function authenticateApiKey(request, env) {
  if (dbUnavailable(env)) return { error: jsonError(503, "not_configured", "APIは準備中です") }
  const auth = request.headers.get("authorization") ?? ""
  const match = auth.match(/^Bearer\s+(kr_(?:test|live)_\S+)$/)
  if (!match) return { error: jsonError(401, "unauthorized", "APIキーが必要です") }
  const key = await env.DB.prepare("SELECT * FROM api_keys WHERE key_hash = ?")
    .bind(await sha256Hex(match[1])).first()
  if (!key || key.status !== "active") {
    return { error: jsonError(401, "unauthorized", "APIキーが無効です") }
  }

  // 分間レート制限
  const minuteBucket = Math.floor(nowSec() / 60)
  const rate = PLANS[key.plan]?.ratePerMinute ?? PLANS.free.ratePerMinute
  const rateRow = await env.DB.prepare(
    `INSERT INTO api_rate_limits (key_id, minute_bucket, count) VALUES (?, ?, 1)
     ON CONFLICT(key_id, minute_bucket) DO UPDATE SET count = count + 1
     RETURNING count`,
  ).bind(key.id, minuteBucket).first()
  if (rateRow.count > rate) {
    return { error: jsonError(429, "rate_limited", "レート制限を超えました。1分待って再試行してください") }
  }

  const yyyymm = jstYearMonth()
  const usage = await env.DB.prepare(
    "SELECT count FROM usage_monthly WHERE key_id = ? AND yyyymm = ?",
  ).bind(key.id, yyyymm).first()
  const decision = decideUsage({
    plan: key.plan,
    count: usage?.count ?? 0,
    overageEnabled: key.overage_enabled === 1,
  })
  if (!decision.allowed) {
    return {
      error: jsonError(403, "quota_exceeded", "月間リクエスト上限に達しました", {
        plan: key.plan, quota: planQuota(key.plan),
      }),
    }
  }
  return { key, overage: decision.overage, yyyymm }
}

// 課金対象（200/404）のときに呼ぶ
export async function recordUsage(env, auth) {
  const { key, overage, yyyymm } = auth
  await env.DB.prepare(
    `INSERT INTO usage_monthly (key_id, yyyymm, count, overage_count) VALUES (?, ?, 1, ?)
     ON CONFLICT(key_id, yyyymm) DO UPDATE SET
       count = count + 1, overage_count = overage_count + excluded.overage_count`,
  ).bind(key.id, yyyymm, overage ? 1 : 0).run()
  await env.DB.prepare("UPDATE api_keys SET last_used_at = ? WHERE id = ?")
    .bind(nowSec(), key.id).run()
  if (overage) {
    const user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(key.user_id).first()
    if (user) await reportOverageToStripeMeter(env, user, 1)
  }
}

// ---------- ルーティング ----------

// 認証系・決済系エンドポイント。該当しなければ null。
export async function handleBillingRoutes(request, env, url) {
  const path = url.pathname
  if (path === "/api/auth/request-link" && request.method === "POST") return handleRequestLink(request, env, url)
  if (path === "/api/auth/verify" && request.method === "GET") return handleVerify(request, env, url)
  if (path === "/api/auth/reissue" && request.method === "POST") return handleReissue(request, env)
  if (path === "/api/checkout" && request.method === "POST") return handleCheckout(request, env, url)
  if (path === "/api/portal" && request.method === "POST") return handlePortal(request, env, url)
  if (path === "/api/stripe/webhook" && request.method === "POST") return handleStripeWebhook(request, env)
  return null
}
