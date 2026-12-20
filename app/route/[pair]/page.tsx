import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronDown, ChevronRight } from "lucide-react"

import { SITE_URL } from "@/app/layout"
import { Button } from "@/components/ui/button"
import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import {
  cityName,
  cityPairSlugFor,
  gasolineYen,
  hubBySlug,
  hubs,
  kmText,
  pairKey,
  pairSlug,
  pairs,
  pairsFetchedAt,
  pairsFetchedDate,
  pairsVehicles,
  parsePairSlug,
  routeHref,
  timeText,
  yen,
  type Hub,
} from "@/lib/pairs"

export function generateStaticParams() {
  return Object.entries(pairs)
    .filter(([, v]) => v && v.fares.etc != null)
    .map(([key]) => {
      const [from, to] = key.split("__")
      return { pair: pairSlug(from, to) }
    })
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ pair: string }>
}): Promise<Metadata> {
  const { pair } = await params
  const parsed = parsePairSlug(pair)
  if (!parsed) return {}
  const { from, to } = parsed
  const data = pairs[pairKey(from.slug, to.slug)]
  const cityPair = cityPairSlugFor(from, to)
  const title = cityPair
    ? `${from.name}ICから${to.name}ICの高速料金は${yen(data?.fares.etc)}（ETC・普通車）`
    : `${cityName(from)}から${cityName(to)}の高速料金は${yen(data?.fares.etc)}（ETC・普通車）｜${from.name}IC→${to.name}IC`
  const km =
    data?.distance_km != null ? `距離${Math.round(data.distance_km)}km、` : ""
  const discountText = [
    data?.fares.midnight != null ? `深夜割引${yen(data.fares.midnight)}` : null,
    data?.fares.holiday != null ? `休日割引${yen(data.fares.holiday)}` : null,
  ]
    .filter(Boolean)
    .join("、")
  const description = `${cityPair ? `${from.name}ICから${to.name}IC` : `${cityName(from)}から${cityName(to)}（${from.name}IC→${to.name}IC）`}の高速料金は、普通車ETCで${yen(data?.fares.etc)}、通常料金${yen(data?.fares.normal)}${discountText ? `、${discountText}` : ""}。${km}${pairsFetchedDate ?? ""}時点の料金です。`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/route/${pair}/` },
    openGraph: { title, description, url: `/route/${pair}/`, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  }
}

export default async function PairPage({
  params,
}: {
  params: Promise<{ pair: string }>
}) {
  const { pair } = await params
  const parsed = parsePairSlug(pair)
  if (!parsed) notFound()
  const { from, to } = parsed
  const data = pairs[pairKey(from.slug, to.slug)]
  if (!data) notFound()
  const reverse = pairs[pairKey(to.slug, from.slug)]
  const gas = gasolineYen(data.distance_km)
  const totalEtc = data.fares.etc != null ? data.fares.etc + (gas ?? 0) : null
  const roundTripEtc = data.fares.etc != null ? data.fares.etc * 2 : null
  const roundTripTotal = totalEtc != null ? totalEtc * 2 : null
  const split = (n: number) => (totalEtc != null ? Math.round(totalEtc / n) : null)
  const cityPair = cityPairSlugFor(from, to)
  const cF = cityName(from)
  const cT = cityName(to)
  const light = pairsVehicles[pairKey(from.slug, to.slug)]?.light
  const perKm =
    data.fares.etc != null && data.distance_km
      ? data.fares.etc / data.distance_km
      : null
  const perKmRank = (() => {
    if (perKm == null) return null
    const all = hubs
      .map((h) => pairs[pairKey(from.slug, h.slug)])
      .filter((p) => p && p.fares.etc != null && p.distance_km)
      .map((p) => p!.fares.etc! / p!.distance_km!)
      .sort((a, b) => a - b)
    return { rank: all.indexOf(perKm) + 1, total: all.length }
  })()

  const faqs = [
    {
      q: cityPair
        ? `${from.name}ICから${to.name}ICまでの高速料金はいくらですか？`
        : `${cF}から${cT}までの高速料金はいくらですか？`,
      a: `${from.name}ICから${to.name}ICまで、普通車の場合、ETC料金は${yen(data.fares.etc)}、通常料金（現金・カード）は${yen(data.fares.normal)}です。`,
    },
    {
      q: `${from.name}ICから${to.name}ICまでの距離と所要時間は？`,
      a: data.distance_km != null
        ? `高速道路の走行距離は${kmText(data.distance_km)}で、所要時間は${timeText(data.distance_km)}が目安です（休憩時間は含みません）。`
        : `所要時間は交通状況によって変わります。`,
    },
    {
      q: `深夜割引・休日割引を使うといくらになりますか？`,
      a:
        data.fares.midnight != null || data.fares.holiday != null
          ? `${data.fares.midnight != null ? `深夜割引（毎日0時〜4時）で${yen(data.fares.midnight)}` : ""}${data.fares.holiday != null ? `${data.fares.midnight != null ? "、" : ""}休日割引（土日祝）で${yen(data.fares.holiday)}` : ""}になります。深夜割引と休日割引は併用できず、条件に合う割引が適用されます。`
          : `この区間では深夜割引・休日割引の適用料金が確認できていません。ETC料金は${yen(data.fares.etc)}です。`,
    },
    ...(light?.etc != null
      ? [
          {
            q: `軽自動車だと高速料金はいくらですか？`,
            a: `軽自動車等の場合、ETC料金は${yen(light.etc)}、通常料金は${yen(light.normal)}です。${light.midnight != null ? `深夜割引で${yen(light.midnight)}` : ""}${light.holiday != null ? `${light.midnight != null ? "、" : ""}休日割引で${yen(light.holiday)}` : ""}${light.midnight != null || light.holiday != null ? "になります。" : ""}`,
          },
        ]
      : []),
    ...(perKm != null && perKmRank
      ? [
          {
            q: `この区間の料金は距離あたりで見ると高いですか？`,
            a: `ETC料金は1kmあたり約${Math.round(perKm)}円です。高速料金は長距離ほど1kmあたりが下がる仕組みのため、${from.name}ICから行ける主要IC${perKmRank.total}区間の中では${perKmRank.rank}番目に安い水準です（短い区間ほど1kmあたりは高くなります）。`,
          },
        ]
      : []),
  ]
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: cityPair ? `${from.name}ICから${to.name}ICの高速料金` : `${cF}から${cT}の高速料金（${from.name}IC→${to.name}IC）`,
        url: `${SITE_URL}/route/${pair}/`,
        inLanguage: "ja",
        ...(pairsFetchedAt ? { dateModified: pairsFetchedAt.slice(0, 10) } : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "高速料金計算", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: `${from.name}IC`, item: `${SITE_URL}/ic/${from.slug}/` },
          {
            "@type": "ListItem",
            position: 3,
            name: `${from.name}ICから${to.name}IC`,
            item: `${SITE_URL}/route/${pair}/`,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  }

  const byDistanceFrom = (origin: Hub) => (a: Hub, b: Hub) => {
    const areaDiff = Number(b.area === origin.area) - Number(a.area === origin.area)
    if (areaDiff !== 0) return areaDiff
    const da = pairs[pairKey(origin.slug, a.slug)]?.distance_km ?? Infinity
    const db = pairs[pairKey(origin.slug, b.slug)]?.distance_km ?? Infinity
    return da - db
  }
  const near = hubs
    .filter((h) => h.slug !== from.slug && h.slug !== to.slug && pairs[pairKey(from.slug, h.slug)])
    .sort(byDistanceFrom(from))
    .slice(0, 12)
  const majorSlugs = ["tokyo", "nagoya", "higashiosaka-minami", "fukuoka", "sendai-miyagi", "sapporo-minami"]
  const major = majorSlugs
    .map((slug) => hubBySlug.get(slug))
    .filter(
      (h): h is Hub =>
        !!h &&
        h.slug !== from.slug &&
        h.slug !== to.slug &&
        !near.some((n) => n.slug === h.slug) &&
        !!pairs[pairKey(from.slug, h.slug)],
    )
    .slice(0, 6)
  const others = [...near, ...major]
  const inbound = hubs
    .filter((h) => h.slug !== from.slug && h.slug !== to.slug && pairs[pairKey(h.slug, to.slug)])
    .sort((a, b) => {
      const da = pairs[pairKey(a.slug, to.slug)]?.distance_km ?? Infinity
      const db = pairs[pairKey(b.slug, to.slug)]?.distance_km ?? Infinity
      return da - db
    })
    .slice(0, 12)

  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader showAppBanner={false} />

      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-12 pt-5">
        <div>
          <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
            <Link href="/" className="hover:text-primary hover:underline">高速料金計算</Link>
            <ChevronRight className="size-3.5" />
            <Link href={`/ic/${from.slug}/`} className="hover:text-primary hover:underline">{from.name}IC</Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">{from.name}ICから{to.name}IC</span>
          </nav>
          <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-[#0f2a52] sm:text-2xl">
            {cityPair
              ? `${from.name}ICから${to.name}ICの高速料金`
              : `${cF}から${cT}の高速料金（${from.name}IC→${to.name}IC）`}
          </h1>
          <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-slate-700">
            {cityPair
              ? `${from.name}ICから${to.name}IC`
              : `${cF}${["higashiosaka-minami", "yokohama-machida", "gifu-hashima"].includes(from.slug) ? `（代表IC：${from.name}IC）` : ""}から${cT}${["higashiosaka-minami", "yokohama-machida", "gifu-hashima"].includes(to.slug) ? `（代表IC：${to.name}IC）` : ""}`}
            までの高速料金は、普通車・ETCで
            <strong className="text-slate-900">{yen(data.fares.etc)}</strong>
            （通常料金{yen(data.fares.normal)}）です。
            {data.distance_km != null && (
              <>距離は{kmText(data.distance_km)}、所要時間は{timeText(data.distance_km)}が目安です。</>
            )}
          </p>
          <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-500">
            普通車／平日昼間／税込。{from.name}IC（{from.route_name}）→{to.name}IC（{to.route_name}）
            {cF !== from.name || cT !== to.name ? "（都市名は代表ICで表示）" : ""}。
            {pairsFetchedDate && <>{pairsFetchedDate}時点の料金データ。</>}
            出典：各道路会社が公表する料金表をもとに算出（
            <Link href="/about/" className="font-bold text-primary hover:underline">算出方法</Link>
            ・
            <a href="https://www.driveplaza.com/" target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline">ドラぷら</a>
            等の公式料金検索でも確認できます）。
          </p>
          {cityPair && (
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
              {cF}〜{cT}間のICの組み合わせや代替ICの料金は
              <Link href={`/city/${cityPair}/`} className="font-bold text-primary hover:underline">
                {cF}から{cT}の高速料金まとめ
              </Link>
              をご覧ください。
            </p>
          )}
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
            {data.fares.midnight != null && (
              <>深夜割引（毎日0時〜4時）で<strong className="text-slate-900">{yen(data.fares.midnight)}</strong></>
            )}
            {data.fares.holiday != null && (
              <>{data.fares.midnight != null ? "、" : ""}休日割引（土日祝）で<strong className="text-slate-900">{yen(data.fares.holiday)}</strong></>
            )}
            {data.fares.midnight != null || data.fares.holiday != null ? "になります。" : ""}
            割引の条件は
            <Link href="/guide/midnight-discount/" className="font-bold text-primary hover:underline">深夜割引の解説</Link>
            ・
            <Link href="/guide/holiday-discount/" className="font-bold text-primary hover:underline">休日割引の解説</Link>
            、休日割引が使えない日は
            <Link href="/guide/holiday-discount-excluded-days/" className="font-bold text-primary hover:underline">適用除外日カレンダー</Link>
            で確認できます。
            割引は対象区間分のみに適用されるため、区間全体では30%引きにならない場合があります。
            {data.breakdown && data.breakdown.length > 0 && (
              <>主な経路は{data.breakdown.map((b) => b.route_name).join("・")}です。</>
            )}
          </p>
        </div>

        {/* 料金サマリー（表形式） */}
        <section aria-label="料金サマリー" className="overflow-hidden rounded-md border border-slate-200 bg-white">
          <h2 className="bg-[#0f2a52] px-4 py-2.5 text-sm font-bold text-white">
            {cityPair ? `${from.name}ICから${to.name}ICの高速料金（普通車）` : `${cF}から${cT}までの高速料金（普通車・${from.name}IC→${to.name}IC）`}
          </h2>
          <div className="grid grid-cols-2 divide-x divide-slate-200">
            {[
              { label: "ETC", amount: data.fares.etc, active: true },
              { label: "通常（現金・カード）", amount: data.fares.normal, active: false },
            ].map((t) => (
              <div
                key={t.label}
                className={`px-3 py-3.5 text-center ${t.active ? "bg-blue-50 shadow-[inset_0_-3px_0_0_var(--primary)]" : ""}`}
              >
                <div className="text-xs font-bold text-slate-600">{t.label}</div>
                <div className="mt-1 text-lg font-bold tabular-nums text-[#0f2a52] sm:text-xl">
                  {yen(t.amount)}
                </div>
              </div>
            ))}
          </div>
          <dl className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-200 text-center sm:grid-cols-4">
            {[
              ["距離", kmText(data.distance_km)],
              ["所要時間（目安）", timeText(data.distance_km)],
              ["ガソリン代（目安）", yen(gas)],
              ["合計（ETC＋ガソリン代）", yen(totalEtc)],
            ].map(([label, value]) => (
              <div key={label} className="px-3 py-3">
                <dt className="text-[11px] font-bold text-slate-500">{label}</dt>
                <dd className="mt-0.5 font-bold tabular-nums text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="grid items-start gap-8 lg:grid-cols-2">
          <section aria-label="料金表" className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <h2 className="bg-[#0f2a52] px-4 py-2.5 text-sm font-bold text-white">料金表（普通車）</h2>
            <table className="w-full border-collapse text-sm">
              <tbody>
                {[
                  ["高速料金（ETC）", yen(data.fares.etc), true],
                  ["通常料金（現金・カード）", yen(data.fares.normal), false],
                  ...(data.fares.midnight != null ? [["深夜割引（毎日0〜4時）", yen(data.fares.midnight), false]] : []),
                  ...(data.fares.holiday != null ? [["休日割引（土日祝）", yen(data.fares.holiday), false]] : []),
                  [`ガソリン代・試算（${kmText(data.distance_km)} ÷ 15km/L × 170円/L）`, yen(gas), false],
                  ["合計（ETC＋ガソリン代、試算）", yen(totalEtc), true],
                  ["往復（ETC料金のみ）", yen(roundTripEtc), false],
                  ["往復合計（ガソリン代込み）", yen(roundTripTotal), true],
                  ["割り勘 4人（1人あたり・片道合計、試算）", yen(split(4)), false],
                ].map(([label, value, strong]) => (
                  <tr key={label as string} className="border-b border-slate-100 last:border-b-0">
                    <th scope="row" className="bg-slate-50 px-4 py-2.5 text-left font-normal text-slate-700">
                      {label}
                    </th>
                    <td
                      className={`px-4 py-2.5 text-right tabular-nums ${
                        strong ? "font-bold text-slate-900" : "text-slate-700"
                      }`}
                    >
                      {value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-slate-200 px-4 py-3">
              <Button render={<Link href="/" />} className="h-11 w-full rounded-md font-bold">
                条件を変えて計算する
              </Button>
            </div>
          </section>

          {((data.breakdown && data.breakdown.length > 0) ||
            (data.passed && data.passed.length > 2)) && (
            <section aria-label="経路の内訳" className="flex flex-col gap-3">
              <SectionTitle>経路の内訳</SectionTitle>
              <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                {data.breakdown && data.breakdown.length > 0 && (
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                      <th scope="col" className="px-4 py-2 font-bold">道路名</th>
                      <th scope="col" className="px-4 py-2 text-right font-bold">距離</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.breakdown.map((b, i) => (
                      <tr key={i} className="border-b border-slate-100 last:border-b-0">
                        <td className="px-4 py-2.5 font-normal text-slate-700">{b.route_name}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                          {b.km.toFixed(1)} km
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
                {data.passed && data.passed.length > 2 && (
                  <p className="border-t border-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-600">
                    {data.passed.join(" → ")}
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
        {reverse && (
          <p className="text-sm text-slate-600">
            逆方向：
            <Link
              href={routeHref(to, from)}
              prefetch={false}
              className="font-bold text-primary hover:underline"
            >
              {cityPair
                ? `${to.name}ICから${from.name}ICの高速料金（ETC ${yen(reverse.fares.etc)}）`
                : `${cT}から${cF}の高速料金（${to.name}IC→${from.name}IC、ETC ${yen(reverse.fares.etc)}）`}
            </Link>
            {reverse.fares.etc != null &&
              data.fares.etc != null &&
              reverse.fares.etc !== data.fares.etc &&
              data.passed?.join(">") !== [...(reverse.passed ?? [])].reverse().join(">") &&
              "。往路と復路で経路が異なる場合があり、料金が違います。"}
          </p>
        )}

        <section aria-label="車種別料金表" className="flex flex-col gap-3">
          <SectionTitle>車種別料金表（{from.name}IC → {to.name}IC）</SectionTitle>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th scope="col" className="px-4 py-2.5 text-left font-bold">車種</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">通常（現金・カード）</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">ETC</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">深夜割引</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">休日割引</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: "軽自動車", fares: pairsVehicles[pairKey(from.slug, to.slug)]?.light },
                  { label: "普通車", fares: data.fares },
                  { label: "中型車", fares: pairsVehicles[pairKey(from.slug, to.slug)]?.medium },
                  { label: "大型車", fares: pairsVehicles[pairKey(from.slug, to.slug)]?.large },
                  { label: "特大車", fares: pairsVehicles[pairKey(from.slug, to.slug)]?.extra_large },
                ].map((row) => (
                  <tr
                    key={row.label}
                    className={`border-b border-slate-100 last:border-b-0 ${row.label === "普通車" ? "bg-blue-50/60 font-bold" : ""}`}
                  >
                    <th scope="row" className="px-4 py-2.5 text-left font-bold text-slate-800">{row.label}</th>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(row.fares?.normal)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(row.fares?.etc)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(row.fares?.midnight)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(row.fares?.holiday)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-slate-100 px-4 py-3 text-xs leading-relaxed text-slate-500">
              休日割引は軽自動車・普通車のみが対象です（中型車以上は「—」）。
              車種区分については
              <Link href="/guide/vehicle-classes/" className="font-bold text-primary hover:underline">車種区分の解説</Link>
              をご覧ください。
            </p>
          </div>
        </section>

        <section aria-label="よくある質問" className="flex flex-col gap-3">
          <SectionTitle>よくある質問</SectionTitle>
          <div className="divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-200 bg-white">
            {faqs.map((f) => (
              <details key={f.q} className="group px-4 py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-bold text-slate-800 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown className="size-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-label="他の区間" className="flex flex-col gap-3">
          <SectionTitle>{cF}から他の都市への高速料金</SectionTitle>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                  <th scope="col" className="px-4 py-2.5 font-bold">区間</th>
                  <th scope="col" className="px-4 py-2.5 font-bold">道路</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">ETC料金</th>
                </tr>
              </thead>
              <tbody>
                {others.map((h) => {
                  const p = pairs[pairKey(from.slug, h.slug)]
                  return (
                    <tr key={h.slug} className="border-b border-slate-100 last:border-b-0 hover:bg-blue-50/60">
                      <td className="px-4 py-2.5">
                        <Link
                          href={routeHref(from, h)}
                          prefetch={false}
                          className="font-bold text-primary hover:underline"
                        >
                          {cF}から{cityName(h)}の高速料金
                        </Link>
                        <span className="ml-2 text-xs text-slate-500">{from.name}IC→{h.name}IC</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{h.route_name}</td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                        {yen(p?.fares.etc)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="text-sm">
            <Link href={`/ic/${from.slug}/`} className="font-bold text-primary hover:underline">
              {from.name}ICの料金一覧を見る
            </Link>
            {" ／ "}
            <Link href="/ic/" className="font-bold text-primary hover:underline">
              IC一覧
            </Link>
          </p>
        </section>

        <section aria-label="到着地への他の区間" className="flex flex-col gap-3">
          <SectionTitle>{cT}へ向かう他の区間の高速料金</SectionTitle>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full border-collapse text-sm">
              <tbody>
                {inbound.map((h) => {
                  const p = pairs[pairKey(h.slug, to.slug)]
                  return (
                    <tr key={h.slug} className="border-b border-slate-100 last:border-b-0 hover:bg-blue-50/60">
                      <td className="px-4 py-2.5">
                        <Link
                          href={routeHref(h, to)}
                          prefetch={false}
                          className="font-bold text-primary hover:underline"
                        >
                          {cityName(h)}から{cT}の高速料金
                        </Link>
                        <span className="ml-2 text-xs text-slate-500">{h.name}IC→{to.name}IC</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                        {yen(p?.fares.etc)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <p className="text-xs leading-relaxed text-slate-500">
          ※料金は普通車の目安です。実際の料金は走行経路や割引の適用条件によって変わる場合があります。
          正確な情報は各道路事業者の公式サイトをご確認ください。
          {pairsFetchedDate && <>料金データ更新日：{pairsFetchedDate}。</>}
          {hubBySlug.get(from.slug)?.area && ""}
        </p>
      </main>

      <SiteFooter />
    </div>
  )
}
