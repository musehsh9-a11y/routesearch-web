import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight } from "lucide-react"

import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import { SapaShops } from "@/components/sapa-shops"
import {
  SAPA_FACILITY_BADGES,
  SAPA_INDEXED_ROUTES,
  sapaBySlug,
  sapaList,
  sapaNeighbors,
  sapaShortName,
  sapaTitle,
  type Sapa,
} from "@/lib/sapa"

export function generateStaticParams() {
  return sapaList.map((s) => ({ slug: s.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const s = sapaBySlug.get(decodeURIComponent(slug))
  if (!s) return {}
  const title = `${sapaTitle(s)}｜${s.route} 設備・店舗・営業時間`
  const routeDir =
    s.direction && !s.route.includes(s.direction) ? `（${s.direction}）` : ""
  const description = `${s.route}${routeDir}の${s.name}の設備、駐車台数、店舗と営業時間をまとめています。`
  return {
    title: { absolute: `${title}｜高速料金計算` },
    description,
    alternates: { canonical: `/sapa/${s.slug}/` },
    // 検索公開は路線単位で試す（2026-12-31決定）。対象外はnoindexのままで、
    // sitemap生成側もnoindexを除外する。
    robots: SAPA_INDEXED_ROUTES.has(s.route)
      ? { index: true, follow: true }
      : { index: false, follow: false },
  }
}

function parkingTotal(s: Sapa): number | null {
  const { large, small } = s.parking
  if (large == null && small == null) return null
  return (large ?? 0) + (small ?? 0)
}

function open24h(s: Sapa): string[] {
  const list: string[] = []
  if (s.facilities.gas_station_hours?.includes("24時間")) list.push("給油")
  if (s.facilities.food24h) list.push("食事")
  if (s.facilities.shop24h) list.push("売店")
  return list
}

export default async function SapaPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const s = sapaBySlug.get(decodeURIComponent(slug))
  if (!s) notFound()
  const { prev, next } = sapaNeighbors(s)
  const total = parkingTotal(s)
  const h24 = open24h(s)
  const badges = SAPA_FACILITY_BADGES.flatMap((b) => {
    const v = s.facilities[b.key]
    if (v === true) return [{ label: b.label, on: true }]
    if (v === false && b.key6) return [{ label: `${b.label}なし`, on: false }]
    return []
  })
  const nearestIc = [s.prev_ic, s.next_ic]
    .filter((x) => x.name)
    .sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9))[0]

  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} />
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-12 pt-5">
        <div>
          <nav
            aria-label="パンくず"
            className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
          >
            <Link href="/" className="hover:text-primary hover:underline">
              高速料金計算
            </Link>
            <ChevronRight className="size-3.5" />
            <Link href="/sapa/" className="hover:text-primary hover:underline">
              SA・PA
            </Link>
            <ChevronRight className="size-3.5" />
            <Link
              href={`/sapa/?route=${encodeURIComponent(s.route)}`}
              className="break-words hover:text-primary hover:underline [overflow-wrap:anywhere]"
            >
              {s.route}
            </Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">{sapaTitle(s)}</span>
          </nav>

          <div className="mt-3 rounded-xl bg-primary px-4 py-5 text-primary-foreground">
            <p className="text-[13px] opacity-85">
              {s.route}
              {s.direction && !s.route.includes(s.direction)
                ? `（${s.direction}）`
                : ""}
            </p>
            <h1 className="mt-1 text-[28px] font-extrabold leading-tight">
              {sapaShortName(s.name)}
            </h1>
            {(prev || next) && (
              <>
                <div className="relative mx-1 mb-1 mt-4 h-1 rounded bg-white/35" aria-hidden>
                  {prev && (
                    <span className="absolute left-[4%] top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
                  )}
                  <span
                    className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-yellow-400"
                    style={{
                      left: prev && next ? "50%" : prev ? "96%" : "4%",
                    }}
                  />
                  {next && (
                    <span className="absolute left-[96%] top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
                  )}
                </div>
                <div className="relative mx-1 h-4 text-[11px] opacity-90">
                  {prev && (
                    <span className="absolute left-[4%] max-w-[38%] -translate-x-1/2 truncate">
                      {sapaShortName(prev.name)}
                    </span>
                  )}
                  <span
                    className="absolute max-w-[38%] -translate-x-1/2 truncate font-bold"
                    style={{
                      left: prev && next ? "50%" : prev ? "96%" : "4%",
                    }}
                  >
                    {sapaShortName(s.name)}
                  </span>
                  {next && (
                    <span className="absolute left-[96%] max-w-[38%] -translate-x-1/2 truncate">
                      {sapaShortName(next.name)}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-slate-200 bg-white px-2 py-3 text-center">
            <span className="block text-[22px] font-extrabold tabular-nums text-slate-900">
              {total != null ? `${total}台` : "—"}
            </span>
            <span className="block text-[11px] leading-tight text-slate-500">
              駐車
              {s.parking.large != null || s.parking.small != null
                ? `（大型${s.parking.large ?? "—"}・小型${s.parking.small ?? "—"}）`
                : ""}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-2 py-3 text-center">
            <span className="block text-[22px] font-extrabold tabular-nums text-slate-900">
              {s.shops.length}件
            </span>
            <span className="block text-[11px] leading-tight text-slate-500">
              店舗・施設
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-2 py-3 text-center">
            <span className="block text-[22px] font-extrabold text-slate-900">
              {h24.length > 0 ? "24時間" : "—"}
            </span>
            <span className="block text-[11px] leading-tight text-slate-500">
              {h24.length > 0 ? h24.join("・") : "24時間営業なし"}
            </span>
          </div>
        </div>

        {badges.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="設備">
            {badges.map((b) => (
              <span
                key={b.label}
                className={
                  b.on
                    ? "rounded-full border-[1.5px] border-primary bg-white px-3 py-1 text-[13px] font-bold text-primary"
                    : "rounded-full border border-slate-200 bg-white px-3 py-1 text-[13px] text-slate-400 line-through"
                }
              >
                {b.label}
              </span>
            ))}
          </div>
        )}

        <section aria-label="基本情報" className="flex flex-col gap-3">
          <SectionTitle>基本情報</SectionTitle>
          <div className="rounded-md border border-slate-200 bg-white px-4">
            <table className="w-full border-collapse text-sm">
              <tbody>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="w-24 py-2.5 pr-3 text-left align-top font-bold text-slate-800">
                    所在地
                  </th>
                  <td className="py-2.5 text-slate-700">
                    {s.address || `${s.prefecture}（詳細住所の公式掲載なし）`}
                  </td>
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="py-2.5 pr-3 text-left align-top font-bold text-slate-800">
                    駐車台数
                  </th>
                  <td className="py-2.5 tabular-nums text-slate-700">
                    {total != null
                      ? `大型${s.parking.large ?? "—"}台／小型${s.parking.small ?? "—"}台`
                      : "公式掲載なし"}
                  </td>
                </tr>
                {s.facilities.fuel && s.facilities.gas_station_hours && (
                  <tr className="border-b border-slate-100">
                    <th scope="row" className="py-2.5 pr-3 text-left align-top font-bold text-slate-800">
                      給油
                    </th>
                    <td className="py-2.5 text-slate-700">
                      {s.facilities.gas_station_hours}
                    </td>
                  </tr>
                )}
                {s.fees.shower != null && (
                  <tr className="border-b border-slate-100">
                    <th scope="row" className="py-2.5 pr-3 text-left align-top font-bold text-slate-800">
                      シャワー料金
                    </th>
                    <td className="py-2.5 text-slate-700">{String(s.fees.shower)}</td>
                  </tr>
                )}
                {s.fees.lodging != null && (
                  <tr className="border-b border-slate-100">
                    <th scope="row" className="py-2.5 pr-3 text-left align-top font-bold text-slate-800">
                      宿泊料金
                    </th>
                    <td className="py-2.5 text-slate-700">{String(s.fees.lodging)}</td>
                  </tr>
                )}
                {(s.prev_ic.name || s.next_ic.name) && (
                  <tr className="border-b border-slate-100">
                    <th scope="row" className="py-2.5 pr-3 text-left align-top font-bold text-slate-800">
                      前後のIC
                    </th>
                    <td className="py-2.5 tabular-nums text-slate-700">
                      {[
                        s.prev_ic.name
                          ? `${s.prev_ic.name}${s.prev_ic.km != null ? `（${s.prev_ic.km}km）` : ""}`
                          : null,
                        s.next_ic.name
                          ? `${s.next_ic.name}${s.next_ic.km != null ? `（${s.next_ic.km}km）` : ""}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" ／ ")}
                    </td>
                  </tr>
                )}
                <tr className="border-b border-slate-100">
                  <th scope="row" className="py-2.5 pr-3 text-left align-top font-bold text-slate-800">
                    運営
                  </th>
                  <td className="py-2.5 text-slate-700">{s.operator}</td>
                </tr>
                <tr>
                  <th scope="row" className="py-2.5 pr-3 text-left align-top font-bold text-slate-800">
                    確認日
                  </th>
                  <td className="py-2.5 tabular-nums text-slate-700">
                    {s.checked_date}（公式情報）
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            設備は公式情報に基づきます。公式に項目がない設備は表示していません。営業時間は変更される場合があります。
          </p>
        </section>

        <section aria-label="店舗と営業時間" className="flex flex-col gap-3">
          <SectionTitle>店舗と営業時間</SectionTitle>
          <SapaShops shops={s.shops} />
        </section>

        {(prev || next) && (
          <section aria-label="隣のSA・PA" className="flex flex-col gap-3">
            <SectionTitle>隣のSA・PA（{s.route}）</SectionTitle>
            <div className="grid grid-cols-2 gap-2">
              {prev ? (
                <Link
                  href={`/sapa/${prev.slug}/`}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm hover:bg-blue-50/60"
                >
                  <span className="block text-[11px] text-slate-500">
                    隣の{prev.type}
                    {prev.direction ? `（${prev.direction}）` : ""}
                  </span>
                  <span className="font-bold text-primary">{sapaShortName(prev.name)}</span>
                </Link>
              ) : (
                <div />
              )}
              {next && (
                <Link
                  href={`/sapa/${next.slug}/`}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-right text-sm hover:bg-blue-50/60"
                >
                  <span className="block text-[11px] text-slate-500">
                    隣の{next.type}
                    {next.direction ? `（${next.direction}）` : ""}
                  </span>
                  <span className="font-bold text-primary">{sapaShortName(next.name)}</span>
                </Link>
              )}
            </div>
          </section>
        )}

        <div className="flex flex-col gap-2">
          <Link
            href="/"
            className="flex h-12 w-full items-center justify-center rounded-xl bg-primary px-4 text-center font-bold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {nearestIc
              ? `最寄りIC（${nearestIc.name}${nearestIc.km != null ? `・${nearestIc.km}km` : ""}）から料金を調べる`
              : `${sapaShortName(s.name)}付近のICから料金を調べる`}
          </Link>
          <p className="text-center text-xs text-slate-500">
            <Link href="/traffic/" className="font-bold text-primary hover:underline">
              通行止め・渋滞マップで見る
            </Link>
            {s.official_url && (
              <>
                {"　／　"}
                <a
                  href={s.official_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  公式ページ（外部リンク）
                </a>
              </>
            )}
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
