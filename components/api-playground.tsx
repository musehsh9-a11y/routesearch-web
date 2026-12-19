"use client"

import { useMemo, useState } from "react"

const PRESETS = [
  { node_id: "TOMEI-01", name: "東京" },
  { node_id: "TOMEI-05", name: "厚木" },
  { node_id: "TOMEI-13", name: "静岡" },
  { node_id: "TOMEI-21", name: "浜松" },
  { node_id: "TOMEI-30", name: "名古屋" },
  { node_id: "TWN-KANSAI-04", name: "京都南" },
  { node_id: "KINKI-10", name: "東大阪南" },
  { node_id: "TWN-KANSAI-18", name: "神戸西" },
  { node_id: "TEN-TOHOKU01-21", name: "仙台宮城" },
  { node_id: "TOHOKU-14", name: "宇都宮" },
  { node_id: "KANETSU-02", name: "高崎" },
  { node_id: "HOKURIKU-09", name: "金沢西" },
  { node_id: "TWN-HIROSHIMA-13", name: "広島" },
  { node_id: "TWN-KYUSHU_KITA-17", name: "福岡" },
  { node_id: "TWN-KYUSHU_CHUO-08", name: "熊本" },
  { node_id: "DOO-23", name: "札幌南" },
]

const CLASSES = [
  { value: "light", label: "軽自動車" },
  { value: "ordinary", label: "普通車" },
  { value: "medium", label: "中型車" },
  { value: "large", label: "大型車" },
  { value: "extra_large", label: "特大車" },
]

type RunResult = {
  status: number
  ms: number
  body: string
}

const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
const labelClass = "flex flex-col gap-1 text-xs font-bold text-slate-600"

export function ApiPlayground() {
  const [from, setFrom] = useState("TOMEI-01")
  const [to, setTo] = useState("TOMEI-30")
  const [vehicleClass, setVehicleClass] = useState("ordinary")
  const [departure, setDeparture] = useState("2026-12-20T10:00")
  const [query, setQuery] = useState("名古屋")
  const [busy, setBusy] = useState<string | null>(null)
  const [fareResult, setFareResult] = useState<RunResult | null>(null)
  const [nodesResult, setNodesResult] = useState<RunResult | null>(null)

  const departureIso = departure ? `${departure}:00+09:00` : ""
  const fareParams = useMemo(() => {
    const p = new URLSearchParams({ from, to, class: vehicleClass })
    if (departureIso) p.set("departure", departureIso)
    return p.toString()
  }, [from, to, vehicleClass, departureIso])

  async function run(kind: "fare" | "nodes") {
    setBusy(kind)
    const started = performance.now()
    try {
      const path =
        kind === "fare"
          ? `/api/fare?${fareParams}`
          : `/api/nodes?q=${encodeURIComponent(query.trim())}`
      const res = await fetch(path, { headers: { accept: "application/json" } })
      const text = await res.text()
      let body = text
      try {
        body = JSON.stringify(JSON.parse(text), null, 2)
      } catch {}
      const result = {
        status: res.status,
        ms: Math.round(performance.now() - started),
        body,
      }
      if (kind === "fare") setFareResult(result)
      else setNodesResult(result)
    } catch (e) {
      const result = {
        status: 0,
        ms: Math.round(performance.now() - started),
        body: e instanceof Error ? e.message : "リクエストに失敗しました",
      }
      if (kind === "fare") setFareResult(result)
      else setNodesResult(result)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <p className="text-base font-extrabold text-[#0f2a52]">ブラウザで試す</p>
        <p className="text-xs leading-relaxed text-slate-500">
          本サイトで使っている計算エンジンに、そのままリクエストを送ります。APIキー不要のデモ実行です（提供予定の有料APIではキーが必要です）。
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <p className="font-mono text-[13px] font-bold text-slate-900">
          <span className="mr-2 rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">GET</span>
          /v1/fare
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>
            from（出発IC）
            <select className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)}>
              {PRESETS.map((p) => (
                <option key={p.node_id} value={p.node_id}>
                  {p.name}（{p.node_id}）
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            to（到着IC）
            <select className={inputClass} value={to} onChange={(e) => setTo(e.target.value)}>
              {PRESETS.map((p) => (
                <option key={p.node_id} value={p.node_id}>
                  {p.name}（{p.node_id}）
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            class（車種）
            <select
              className={inputClass}
              value={vehicleClass}
              onChange={(e) => setVehicleClass(e.target.value)}
            >
              {CLASSES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}（{c.value}）
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            departure（出発日時）
            <input
              className={inputClass}
              type="datetime-local"
              value={departure}
              onChange={(e) => setDeparture(e.target.value)}
            />
          </label>
        </div>
        <pre className="overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-[11px] leading-relaxed text-slate-700">
          {`curl "https://api.kosoku-ryokin.com/v1/fare?${fareParams.replace(/\+/g, "%2B")}" \\\n  -H "Authorization: Bearer <redacted>"`}
        </pre>
        <div>
          <button
            type="button"
            onClick={() => run("fare")}
            disabled={busy !== null}
            className="rounded-md bg-primary px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {busy === "fare" ? "実行中…" : "実行する"}
          </button>
        </div>
        {fareResult && <ResultView result={fareResult} />}
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-100 pt-5">
        <p className="font-mono text-[13px] font-bold text-slate-900">
          <span className="mr-2 rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">GET</span>
          /v1/nodes
        </p>
        <label className={labelClass}>
          q（IC名の一部）
          <input
            className={inputClass}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="例：名古屋"
          />
        </label>
        <div>
          <button
            type="button"
            onClick={() => run("nodes")}
            disabled={busy !== null || query.trim().length === 0}
            className="rounded-md bg-primary px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {busy === "nodes" ? "実行中…" : "実行する"}
          </button>
        </div>
        {nodesResult && <ResultView result={nodesResult} />}
      </div>
    </div>
  )
}

function ResultView({ result }: { result: RunResult }) {
  const ok = result.status >= 200 && result.status < 300
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-bold">
        <span className={ok ? "text-emerald-700" : "text-red-700"}>
          {result.status === 0 ? "通信エラー" : `HTTP ${result.status}`}
        </span>
        <span className="ml-2 font-normal text-slate-500">{result.ms} ms</span>
      </p>
      <pre className="max-h-96 overflow-auto rounded-lg bg-[#0f2a52] p-4 font-mono text-[11px] leading-relaxed text-slate-100">
        {result.body}
      </pre>
    </div>
  )
}
