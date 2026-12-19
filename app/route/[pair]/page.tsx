import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronDown, ChevronRight } from "lucide-react"

import { SITE_URL } from "@/app/layout"
import { Button } from "@/components/ui/button"
import { ListRow, SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import {
  gasolineYen,
  hubBySlug,
  hubs,
  kmText,
  pairKey,
  pairSlug,
  pairs,
  parsePairSlug,
  timeText,
  yen,
} from "@/lib/pairs"

export function generateStaticParams() {
  return Object.entries(pairs)
    .filter(([, v]) => v)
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
  const title = `${from.name}ICから${to.name}IC 高速料金｜ETC${yen(data?.fares.etc)}・通常${yen(data?.fares.normal)}`
  const description = `${from.name}IC（${from.route_name}）から${to.name}IC（${to.route_name}）までの高速料金は、普通車でETC${yen(data?.fares.etc)}、通常${yen(data?.fares.normal)}、深夜割引・休日割引で${yen(data?.fares.midnight)}。距離は${kmText(data?.distance_km)}、所要時間は${timeText(data?.distance_km)}が目安です。ガソリン代や合計金額も確認できます。`
  return {
    title,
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

  const faqs = [
    {
      q: `${from.name}ICから${to.name}ICまでの高速料金はいくらですか？`,
      a: `普通車の場合、ETC料金は${yen(data.fares.etc)}、通常料金（現金・カード）は${yen(data.fares.normal)}です。深夜割引・休日割引が適用されると${yen(data.fares.midnight)}になります。`,
    },
    {
      q: `${from.name}ICから${to.name}ICまでの距離と所要時間は？`,
      a: `高速道路の走行距離は${kmText(data.distance_km)}で、所要時間は${timeText(data.distance_km)}が目安です（休憩時間は含みません）。`,
    },
    {
      q: `ガソリン代を含めた合計はいくらですか？`,
      a: `燃費15km/L、ガソリン170円/Lの場合、ガソリン代は約${yen(gas)}です。ETC料金と合わせた合計は約${yen(totalEtc)}になります。`,
    },
  ]
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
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

  const others = hubs
    .filter((h) => h.slug !== from.slug && h.slug !== to.slug && pairs[pairKey(from.slug, h.slug)])
    .slice(0, 12)

  return (
    <div className="min-h-svh bg-[#f2f2f7]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <main className="mx-auto flex max-w-[680px] flex-col gap-3 px-4 pb-8 pt-5">
        <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 px-1 text-xs text-slate-500">
          <Link href="/" className="hover:text-primary">高速料金計算</Link>
          <ChevronRight className="size-3.5" />
          <Link href={`/ic/${from.slug}/`} className="hover:text-primary">{from.name}IC</Link>
          <ChevronRight className="size-3.5" />
          <span aria-current="page">{from.name}ICから{to.name}IC</span>
        </nav>

        <div className="px-1 pt-1">
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-900">
            {from.name}ICから{to.name}ICの高速料金
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            {from.name}IC（{from.route_name}）から{to.name}IC（{to.route_name}）まで、
            普通車の高速料金は<strong className="text-slate-800">ETC {yen(data.fares.etc)}</strong>、
            通常料金は<strong className="text-slate-800">{yen(data.fares.normal)}</strong>です。
            距離は{kmText(data.distance_km)}、所要時間は{timeText(data.distance_km)}が目安です。
          </p>
        </div>

        {/* 料金タブ風サマリー（アプリのResult画面） */}
        <section aria-label="料金サマリー" className="pt-1">
          <div className="grid grid-cols-3 border-b border-slate-200">
            {[
              { label: "ETC", amount: data.fares.etc, active: true },
              { label: "ETC2.0", amount: data.fares.etc, active: false },
              { label: "通常", amount: data.fares.normal, active: false },
            ].map((t) => (
              <div
                key={t.label}
                className={`relative flex flex-col items-center gap-0.5 px-1 pb-2.5 pt-1 ${t.active ? "text-slate-900" : "text-slate-500"}`}
              >
                <span className="text-[13px] font-semibold">{t.label}</span>
                <span className="text-[15px] font-bold tabular-nums">{yen(t.amount)}</span>
                {t.active && (
                  <span
                    aria-hidden
                    className="absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                  />
                )}
              </div>
            ))}
          </div>
        </section>

        <section
          aria-label="区間"
          className="relative rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
        >
          <span
            aria-hidden
            className="absolute bottom-9 left-[25px] top-9 border-l-2 border-dotted border-slate-300"
          />
          <div className="relative flex flex-col gap-3">
            {[
              { label: "From", name: from.name, route: from.route_name },
              { label: "To", name: to.name, route: to.route_name },
            ].map((row) => (
              <div key={row.label} className="flex items-start gap-3.5">
                <span className="mt-[7px] flex w-3 shrink-0 justify-center">
                  <span className="size-2.5 rounded-full bg-slate-400" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold tracking-wide text-slate-500">
                    {row.label}
                  </div>
                  <div className="truncate text-lg font-bold leading-snug tracking-tight text-slate-800">
                    {row.name}
                  </div>
                  <div className="truncate text-xs text-slate-500">{row.route}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="rounded-[16px] bg-[#232a3d] px-5 py-3.5 text-[15px] font-medium text-white">
          所要時間 {timeText(data.distance_km)}・
          {data.distance_km != null ? `${Math.round(data.distance_km)}km` : "—"}
        </div>

        <section
          aria-label="合計金額"
          className="rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
        >
          <div className="text-[32px] font-extrabold leading-none tabular-nums tracking-tight text-slate-800">
            {totalEtc != null ? totalEtc.toLocaleString("ja-JP") : "—"}
          </div>
          <div className="mt-1.5 text-xs font-medium text-slate-500">
            合計金額（ETC＋ガソリン代・燃費15km/L・170円/L）
          </div>
        </section>

        <section
          aria-label="料金表"
          className="rounded-[20px] bg-white px-5 py-2 shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
        >
          <h2 className="sr-only">料金表（普通車）</h2>
          <dl className="divide-y divide-slate-100">
            <div className="flex items-center gap-3 py-3.5">
              <span aria-hidden className="size-3.5 shrink-0 rounded-[4px] bg-primary" />
              <dt className="flex-1 text-[15px] font-medium text-slate-800">高速料金（ETC）</dt>
              <dd className="text-[15px] font-bold tabular-nums text-slate-800">{yen(data.fares.etc)}</dd>
            </div>
            <div className="flex items-center gap-3 py-3.5">
              <span aria-hidden className="size-3.5 shrink-0 rounded-[4px] bg-cyan-400" />
              <dt className="flex-1 text-[15px] font-medium text-slate-800">
                ガソリン代
                <span className="block text-xs font-normal text-slate-500">
                  {kmText(data.distance_km)} ÷ 15km/L × 170円/L
                </span>
              </dt>
              <dd className="text-[15px] font-bold tabular-nums text-slate-800">{yen(gas)}</dd>
            </div>
            {[
              ["通常料金（現金・カード）", data.fares.normal],
              ["深夜割引（0〜4時・30%OFF）", data.fares.midnight],
              ["休日割引（土日祝・30%OFF）", data.fares.holiday],
            ].map(([label, value]) => (
              <div key={label as string} className="flex items-center gap-3 py-3">
                <span aria-hidden className="size-3.5 shrink-0" />
                <dt className="flex-1 text-sm text-slate-500">{label}</dt>
                <dd className="text-sm tabular-nums text-slate-600">{yen(value as number | null)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <Button
          render={<Link href="/" />}
          className="h-[52px] w-full rounded-full text-[17px] font-bold shadow-none"
        >
          条件を変えて計算する
        </Button>

        {data.breakdown && data.breakdown.length > 0 && (
          <section aria-label="経路の内訳" className="flex flex-col gap-2 pt-3">
            <SectionTitle>経路の内訳</SectionTitle>
            <div className="rounded-[20px] bg-white px-5 py-2 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
              <ul className="divide-y divide-slate-100">
                {data.breakdown.map((b, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="font-medium text-slate-700">{b.route_name}</span>
                    <span className="tabular-nums text-slate-500">{b.km.toFixed(1)} km</span>
                  </li>
                ))}
              </ul>
              {data.passed && data.passed.length > 2 && (
                <p className="border-t border-slate-100 py-3.5 text-sm leading-relaxed text-slate-500">
                  {data.passed.join(" → ")}
                </p>
              )}
            </div>
            {reverse && (
              <p className="px-1 pt-1 text-sm text-slate-500">
                逆方向：
                <Link
                  href={`/route/${pairSlug(to.slug, from.slug)}/`}
                  className="font-bold text-primary hover:opacity-70"
                >
                  {to.name}ICから{from.name}IC（ETC {yen(reverse.fares.etc)}）
                </Link>
              </p>
            )}
          </section>
        )}

        <section aria-label="よくある質問" className="flex flex-col gap-2 pt-3">
          <SectionTitle>よくある質問</SectionTitle>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-[20px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            {faqs.map((f) => (
              <details key={f.q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-bold text-slate-800 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown className="size-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-label="他の区間" className="flex flex-col gap-2 pt-3">
          <SectionTitle>{from.name}ICから他のICへの料金</SectionTitle>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-[20px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            {others.map((h) => {
              const p = pairs[pairKey(from.slug, h.slug)]
              return (
                <ListRow
                  key={h.slug}
                  href={`/route/${pairSlug(from.slug, h.slug)}/`}
                  title={`${from.name}IC → ${h.name}IC`}
                  sub={h.route_name}
                  value={`ETC ${yen(p?.fares.etc)}`}
                />
              )
            })}
          </div>
          <p className="px-1 pt-1 text-sm">
            <Link href={`/ic/${from.slug}/`} className="font-bold text-primary hover:opacity-70">
              {from.name}ICの料金一覧を見る
            </Link>
            {" ／ "}
            <Link href="/ic/" className="font-bold text-primary hover:opacity-70">
              IC一覧
            </Link>
          </p>
        </section>

        <p className="px-1 pt-2 text-xs leading-relaxed text-slate-500">
          ※料金は普通車の目安です。実際の料金は走行経路や割引の適用条件によって変わる場合があります。
          正確な情報は各道路事業者の公式サイトをご確認ください。
          {hubBySlug.get(from.slug)?.area && ""}
        </p>
      </main>

      <SiteFooter />
    </div>
  )
}
