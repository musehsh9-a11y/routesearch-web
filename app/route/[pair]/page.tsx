import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Car, ChevronRight, Clock, Fuel, Route } from "lucide-react"

import { SITE_URL } from "@/app/layout"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
    <div className="min-h-svh bg-gradient-to-b from-primary/[0.07] via-background to-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.png" alt="高速料金計算のアプリアイコン" width={40} height={40} className="size-10 rounded-xl" />
            <span>
              <span className="block font-extrabold leading-tight">高速料金計算</span>
              <span className="block text-xs text-muted-foreground">
                ETC・通常・割引・ガソリン代をまとめて
              </span>
            </span>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 sm:py-10">
        <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <Link href="/" className="hover:text-primary">高速料金計算</Link>
          <ChevronRight className="size-3.5" />
          <Link href={`/ic/${from.slug}/`} className="hover:text-primary">{from.name}IC</Link>
          <ChevronRight className="size-3.5" />
          <span aria-current="page">{from.name}ICから{to.name}IC</span>
        </nav>

        <section className="flex flex-col gap-3">
          <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">
            {from.name}ICから{to.name}ICの高速料金
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            {from.name}IC（{from.route_name}）から{to.name}IC（{to.route_name}）まで、
            普通車の高速料金は<strong className="text-foreground">ETC {yen(data.fares.etc)}</strong>、
            通常料金は<strong className="text-foreground">{yen(data.fares.normal)}</strong>です。
            距離は{kmText(data.distance_km)}、所要時間は{timeText(data.distance_km)}が目安です。
          </p>
        </section>

        <section className="overflow-hidden rounded-2xl border bg-card shadow-lg shadow-primary/5">
          <div className="flex items-center justify-between border-b bg-primary/[0.04] px-5 py-4">
            <h2 className="flex items-center gap-2 font-extrabold">
              <Route className="text-primary" /> 料金表（普通車）
            </h2>
            <Badge variant="secondary">{kmText(data.distance_km)}</Badge>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {[
                ["ETC料金", data.fares.etc, true],
                ["通常料金（現金・カード）", data.fares.normal, false],
                ["深夜割引（0〜4時・30%OFF）", data.fares.midnight, false],
                ["休日割引（土日祝・30%OFF）", data.fares.holiday, false],
              ].map(([label, value, strong]) => (
                <tr key={label as string} className="border-b last:border-0">
                  <th scope="row" className="px-5 py-3.5 text-left font-medium text-muted-foreground">
                    {label}
                  </th>
                  <td
                    className={`px-5 py-3.5 text-right tabular-nums ${strong ? "text-xl font-extrabold text-primary" : "font-bold"}`}
                  >
                    {yen(value as number | null)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between bg-[oklch(0.24_0.06_260)] px-5 py-3 text-sm text-white">
            <span className="flex items-center gap-2">
              <Clock /> {timeText(data.distance_km)}
            </span>
            <span className="font-bold tabular-nums">{kmText(data.distance_km)}</span>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border bg-card p-5">
            <h2 className="flex items-center gap-2 font-extrabold">
              <Fuel className="text-primary" /> ガソリン代・合計
            </h2>
            <dl className="mt-3 flex flex-col gap-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">ガソリン代（燃費15km/L・170円/L）</dt>
                <dd className="font-bold tabular-nums">{yen(gas)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">合計（ETC＋ガソリン代）</dt>
                <dd className="font-extrabold tabular-nums text-primary">{yen(totalEtc)}</dd>
              </div>
            </dl>
            <Button render={<Link href="/" />} className="mt-4 w-full font-bold">
              条件を変えて計算する
            </Button>
          </div>
          <div className="rounded-2xl border bg-card p-5">
            <h2 className="flex items-center gap-2 font-extrabold">
              <Car className="text-primary" /> 経路の内訳
            </h2>
            {data.breakdown && data.breakdown.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                {data.breakdown.map((b, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span>{b.route_name}</span>
                    <span className="tabular-nums text-muted-foreground">{b.km.toFixed(1)} km</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">—</p>
            )}
            {reverse && (
              <p className="mt-4 text-sm">
                逆方向：
                <Link
                  href={`/route/${pairSlug(to.slug, from.slug)}/`}
                  className="font-bold text-primary hover:underline"
                >
                  {to.name}ICから{from.name}IC（ETC {yen(reverse.fares.etc)}）
                </Link>
              </p>
            )}
          </div>
        </section>

        {data.passed && data.passed.length > 2 && (
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="font-extrabold">通過する主なIC・JCT</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {data.passed.join(" → ")}
            </p>
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-extrabold">よくある質問</h2>
          {faqs.map((f) => (
            <details key={f.q} className="rounded-2xl border bg-card px-5 py-4">
              <summary className="cursor-pointer font-bold">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-extrabold">{from.name}ICから他のICへの料金</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {others.map((h) => {
              const p = pairs[pairKey(from.slug, h.slug)]
              return (
                <li key={h.slug}>
                  <Link
                    href={`/route/${pairSlug(from.slug, h.slug)}/`}
                    className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-sm hover:border-primary/40"
                  >
                    <span className="font-medium">
                      {from.name}IC → {h.name}IC
                    </span>
                    <span className="font-bold tabular-nums text-primary">
                      ETC {yen(p?.fares.etc)}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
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

        <p className="text-xs leading-relaxed text-muted-foreground">
          ※料金は普通車の目安です。実際の料金は走行経路や割引の適用条件によって変わる場合があります。
          正確な情報は各道路事業者の公式サイトをご確認ください。
          {hubBySlug.get(from.slug)?.area && ""}
        </p>
      </main>
    </div>
  )
}
