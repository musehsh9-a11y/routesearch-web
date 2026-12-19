"use client"

import { useState } from "react"

// 申込導線。Freeはマジックリンク、Standard/ProはStripe Checkoutへ。
// バックエンド未設定（503）の間は「準備中」として案内する。
export function ApiSignup() {
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function post(path: string, body: unknown) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    const data = (await res.json().catch(() => null)) as
      | { url?: string; message?: string; error?: { message?: string } }
      | null
    return { res, data }
  }

  async function signupFree() {
    setBusy("free")
    setMessage(null)
    try {
      const { res, data } = await post("/api/auth/request-link", { email })
      if (res.ok) setMessage("ログインリンクをメールで送信しました。メールを確認してください。")
      else if (res.status === 503) setMessage("申込受付は準備中です。開始までお待ちください。")
      else setMessage(data?.error?.message ?? "送信に失敗しました。")
    } catch {
      setMessage("送信に失敗しました。")
    } finally {
      setBusy(null)
    }
  }

  async function checkout(plan: "standard" | "pro") {
    setBusy(plan)
    setMessage(null)
    try {
      const { res, data } = await post("/api/checkout", { plan, email })
      if (res.ok && data?.url) {
        window.location.href = data.url
        return
      }
      if (res.status === 503) setMessage("申込受付は準備中です。開始までお待ちください。")
      else setMessage(data?.error?.message ?? "決済ページの作成に失敗しました。")
    } catch {
      setMessage("決済ページの作成に失敗しました。")
    } finally {
      setBusy(null)
    }
  }

  const buttonClass =
    "rounded-lg px-4 py-2.5 text-sm font-bold transition-opacity hover:opacity-85 disabled:opacity-50"

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <label className="flex flex-col gap-1 text-xs font-bold text-slate-600">
        メールアドレス
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={signupFree}
          disabled={busy !== null || !email}
          className={`${buttonClass} border border-slate-300 bg-white text-[#0f2a52]`}
        >
          {busy === "free" ? "送信中…" : "Freeで始める"}
        </button>
        <button
          type="button"
          onClick={() => checkout("standard")}
          disabled={busy !== null || !email}
          className={`${buttonClass} bg-[#0f2a52] text-white`}
        >
          {busy === "standard" ? "移動中…" : "Standardを申し込む"}
        </button>
        <button
          type="button"
          onClick={() => checkout("pro")}
          disabled={busy !== null || !email}
          className={`${buttonClass} bg-primary text-white`}
        >
          {busy === "pro" ? "移動中…" : "Proを申し込む"}
        </button>
      </div>
      {message && <p className="text-xs text-slate-600">{message}</p>}
      <p className="text-xs text-slate-500">
        Freeはメール認証のみでAPIキーを発行します。有料プランはStripeの決済ページへ移動します。
      </p>
    </div>
  )
}
