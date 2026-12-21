"use client"

// 検索結果画面と区間ページ（静的）で共通の料金表示UI。
// 区間ページではビルド時にHTMLへ描画されるため、SEO用の本文はそのまま残る。
import { useState } from "react"
import { ChevronDown } from "lucide-react"

import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { track } from "@/lib/analytics"
import { RouteMap } from "@/components/route-map"

export type FareViewData = {
  fromName: string
  fromSub?: string
  viaName?: string
  toName: string
  toSub?: string
  vehicleLabel: string
  distanceKm: number | null
  fares: {
    normal: number | null
    etc: number | null
    midnight: number | null
    holiday: number | null
  }
  /** 出発条件で適用されるETC料金（検索結果用）。静的ページではETC料金そのもの */
  appliedEtc: number | null
  breakdown: { route_name: string; km: number | null }[]
  passed: string[]
  /** 所要時間の表示（例: 01:41 → 03:20頃（約1時間39分・概算））。無ければ概算時間のみ */
  timeLabel?: string
  fuelEconomy?: string
  fuelPrice?: string
  initialPeople?: string
}

const yen = (v: number | null | undefined) =>
  v == null ? "—" : `${v.toLocaleString("ja-JP")}円`
const kmText = (v: number | null | undefined) =>
  v == null ? "—" : `${v.toFixed(1)} km`

export function FareResultView({ data }: { data: FareViewData }) {
  const [tab, setTab] = useState("etc")
  const [people, setPeople] = useState(data.initialPeople ?? "1")
  const fuelEconomy = data.fuelEconomy ?? "15.0"
  const fuelPrice = data.fuelPrice ?? "170"

  const toll = tab === "normal" ? data.fares.normal : data.appliedEtc
  const economy = parseFloat(fuelEconomy) || 0
  const price = parseFloat(fuelPrice) || 0
  const gasoline =
    data.distanceKm != null && economy > 0
      ? Math.round((data.distanceKm / economy) * price)
      : null
  const total = toll != null ? toll + (gasoline ?? 0) : null
  const peopleCount = Math.max(1, Math.min(99, parseInt(people) || 1))
  const perPerson = total != null ? Math.ceil(total / peopleCount) : null
  const minutes =
    data.distanceKm != null ? Math.round((data.distanceKm / 84) * 60) : null
  const durationLabel =
    minutes == null
      ? "—"
      : `約${Math.floor(minutes / 60)}時間${minutes % 60 ? `${minutes % 60}分` : ""}`

  const fareTabs = [
    { value: "etc", label: "ETC", amount: data.appliedEtc },
    { value: "etc2", label: "ETC2.0", amount: data.appliedEtc },
    { value: "normal", label: "通常（現金・カード）", amount: data.fares.normal },
  ]

  return (
    <div className="flex flex-col gap-6">
      {/* 料金区分の選択（表形式） */}
      <section aria-label="高速料金" className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <h2 className="bg-[#0f2a52] px-4 py-2.5 text-sm font-bold text-white">
          高速料金（{data.vehicleLabel}）
        </h2>
        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(String(v))
            track("discount_select", { discount_type: String(v) })
          }}
        >
          <TabsList className="grid h-auto w-full grid-cols-3 gap-0 rounded-none bg-white p-0 group-data-horizontal/tabs:h-auto">
            {fareTabs.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className="flex-col gap-1 rounded-none border-r border-slate-200 px-2 py-3.5 text-slate-600 last:border-r-0 data-active:bg-blue-50 data-active:text-[#0f2a52] data-active:shadow-[inset_0_-3px_0_0_var(--primary)]"
              >
                <span className="text-xs font-bold sm:text-[13px]">{t.label}</span>
                <span className="text-lg font-extrabold tabular-nums sm:text-xl">{yen(t.amount)}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </section>

      {/* 区間・距離・時間（表形式） */}
      <section aria-label="区間と所要時間" className="overflow-x-auto rounded-md border border-slate-200 bg-white">
        <table className="w-full border-collapse text-sm">
          <tbody>
            {[
              { label: "出発地", name: data.fromName, sub: data.fromSub },
              ...(data.viaName ? [{ label: "経由地", name: data.viaName, sub: undefined }] : []),
              { label: "到着地", name: data.toName, sub: data.toSub },
            ].map((row) => (
              <tr key={row.label} className="border-b border-slate-100">
                <th scope="row" className="w-24 bg-slate-50 px-4 py-2.5 text-left font-bold text-slate-700">
                  {row.label}
                </th>
                <td className="px-4 py-2.5">
                  <span className="font-bold text-slate-900">{row.name}</span>
                  {row.sub && <span className="ml-2 text-xs text-slate-500">{row.sub}</span>}
                </td>
              </tr>
            ))}
            <tr className="border-b border-slate-100">
              <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold text-slate-700">
                距離
              </th>
              <td className="px-4 py-2.5 tabular-nums">{kmText(data.distanceKm)}</td>
            </tr>
            <tr>
              <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold text-slate-700">
                所要時間
              </th>
              <td className="px-4 py-2.5 tabular-nums">
                {data.timeLabel ?? `${durationLabel}（概算）`}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <RouteMap passed={data.passed} fromName={data.fromName} toName={data.toName} />

      {/* 合計・割り勘 */}
      <section aria-label="合計金額" className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <h2 className="bg-[#0f2a52] px-4 py-2.5 text-sm font-bold text-white">
          合計金額（高速料金＋ガソリン代）
        </h2>
        <div className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="flex items-center justify-between gap-4 px-4 py-4">
            <div>
              <div className="text-xs font-bold text-slate-500">合計</div>
              <div className="mt-0.5 text-3xl font-extrabold tabular-nums text-[#0f2a52]">
                {total != null ? `${total.toLocaleString("ja-JP")}円` : "—"}
              </div>
            </div>
            <label className="flex items-center gap-1.5 text-sm text-slate-600">
              ÷
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                aria-label="人数"
                value={people}
                onChange={(e) => setPeople(e.target.value)}
                className="h-10 w-16 rounded-md border-slate-300 text-center font-bold tabular-nums shadow-none"
              />
              人
            </label>
          </div>
          <div className="px-4 py-4">
            <div className="text-xs font-bold text-slate-500">
              一人あたり（{peopleCount}人・切り上げ）
            </div>
            <div className="mt-0.5 text-3xl font-extrabold tabular-nums text-slate-900">
              {perPerson != null ? `${perPerson.toLocaleString("ja-JP")}円` : "—"}
            </div>
          </div>
        </div>
      </section>

      {/* 内訳（表形式） */}
      <section id="breakdown" aria-label="料金内訳" className="scroll-mt-24 overflow-x-auto rounded-md border border-slate-200 bg-white">
        <h2 className="bg-[#0f2a52] px-4 py-2.5 text-sm font-bold text-white">料金内訳</h2>
        <table className="w-full border-collapse text-sm">
          <tbody>
            <tr className="border-b border-slate-100">
              <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold text-slate-700">
                高速料金（{tab === "normal" ? "通常" : tab === "etc2" ? "ETC2.0" : "ETC"}）
              </th>
              <td className="px-4 py-2.5 text-right font-bold tabular-nums">{yen(toll)}</td>
            </tr>
            <tr className="border-b border-slate-100">
              <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-bold text-slate-700">
                ガソリン代
                <span className="block text-xs font-normal text-slate-500">
                  {kmText(data.distanceKm)} ÷ {fuelEconomy}km/L × {fuelPrice}円/L
                </span>
              </th>
              <td className="px-4 py-2.5 text-right font-bold tabular-nums">{yen(gasoline)}</td>
            </tr>
            {(
              [
                ["通常料金（現金・カード）", data.fares.normal],
                ["ETC料金（割引前）", data.fares.etc],
                ["深夜割引料金（0〜4時）", data.fares.midnight],
                ["休日割引料金（土日祝）", data.fares.holiday],
              ] as [string, number | null][]
            )
              .filter(([, value]) => value != null)
              .map(([label, value]) => (
                <tr key={label} className="border-b border-slate-100 last:border-b-0">
                  <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-medium text-slate-600">
                    {label}
                  </th>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(value)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>

      {data.breakdown.length > 0 && (
        <section aria-label="経路の内訳" className="overflow-hidden rounded-md border border-slate-200 bg-white">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 [&::-webkit-details-marker]:hidden">
              道路別の内訳・通過IC
              <ChevronDown className="size-4 text-slate-400 transition-transform group-open:rotate-180" />
            </summary>
            <div className="overflow-x-auto border-t border-slate-200">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                    <th scope="col" className="px-4 py-2 font-bold">道路名</th>
                    <th scope="col" className="px-4 py-2 text-right font-bold">距離</th>
                  </tr>
                </thead>
                <tbody>
                  {data.breakdown.map((r, i) => (
                    <tr key={`${r.route_name}-${i}`} className="border-b border-slate-100 last:border-b-0">
                      <td className="px-4 py-2.5 font-medium text-slate-700">{r.route_name}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                        {r.km == null ? "—" : `${r.km.toFixed(1)} km`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.passed.length > 0 && (
                <p className="border-t border-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-600">
                  {data.passed.join(" → ")}
                </p>
              )}
            </div>
          </details>
        </section>
      )}
    </div>
  )
}
