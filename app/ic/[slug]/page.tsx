import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight } from "lucide-react"

import { SITE_URL } from "@/app/layout"
import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import { hubBySlug, hubs, kmText, pairKey, pairSlug, pairs, pairsFetchedAt, pairsFetchedDate, timeText, yen } from "@/lib/pairs"

export function generateStaticParams() {
  return hubs.map((h) => ({ slug: h.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const hub = hubBySlug.get(slug)
  if (!hub) return {}
  const title = `${hub.name}IC 高速料金一覧｜行き先別ETC・通常料金`
  const description = `${hub.name}IC（${hub.route_name}）から主要ICまでの高速料金一覧。普通車のETC料金・通常料金・深夜割引・休日割引、距離、所要時間の目安をまとめています。`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/ic/${slug}/` },
    openGraph: { title, description, url: `/ic/${slug}/`, type: "website", images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
  }
}

export default async function IcPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const hub = hubBySlug.get(slug)
  if (!hub) notFound()
  const rows = hubs
    .filter((h) => h.slug !== slug)
    .map((h) => ({ hub: h, data: pairs[pairKey(slug, h.slug)] }))
    .filter((r) => r.data)
    .sort((a, b) => (a.data!.distance_km ?? 1e9) - (b.data!.distance_km ?? 1e9))

  const nearby = rows.slice(0, 5)
  const sameRoute = hubs.filter((h) => h.slug !== slug && h.route_name === hub.route_name)
  const cheapest = [...rows].sort((a, b) => (a.data!.fares.etc ?? 1e9) - (b.data!.fares.etc ?? 1e9))[0]
  const farthest = rows[rows.length - 1]
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: `${hub.name}ICの高速料金一覧`,
        url: `${SITE_URL}/ic/${slug}/`,
        inLanguage: "ja",
        ...(pairsFetchedAt ? { dateModified: pairsFetchedAt.slice(0, 10) } : {}),
      },
      {
        "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "高速料金計算", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "IC一覧", item: `${SITE_URL}/ic/` },
        { "@type": "ListItem", position: 3, name: `${hub.name}IC`, item: `${SITE_URL}/ic/${slug}/` },
        ],
      },
      {
        "@type": "ItemList",
        name: `${hub.name}ICから主要ICへの高速料金一覧`,
        itemListElement: rows.slice(0, 20).map((r, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: `${hub.name}ICから${r.hub.name}IC`,
          url: `${SITE_URL}/route/${pairSlug(slug, r.hub.slug)}/`,
        })),
      },
    ],
  }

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
            <Link href="/ic/" className="hover:text-primary hover:underline">IC一覧</Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">{hub.name}IC</span>
          </nav>
          <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-[#0f2a52] sm:text-2xl">
            {hub.name}ICの高速料金一覧
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
            {hub.name}IC（{hub.route_name}・{hub.area}）から主要IC{rows.length}か所までの普通車料金を、近い順に並べています。
          </p>
        </div>

        <section aria-label="料金一覧" className="flex flex-col gap-3">
          <SectionTitle>{hub.name}ICから主要ICへ（普通車）</SectionTitle>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                  <th scope="col" className="px-4 py-2.5 font-bold">区間</th>
                  <th scope="col" className="px-4 py-2.5 font-bold">道路</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">距離</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">所要時間</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">ETC料金</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">通常料金</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ hub: h, data }) => (
                  <tr key={h.slug} className="border-b border-slate-100 last:border-b-0 hover:bg-blue-50/60">
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/route/${pairSlug(slug, h.slug)}/`}
                        className="font-bold text-primary hover:underline"
                      >
                        {hub.name}IC → {h.name}IC
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{h.route_name}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {kmText(data!.distance_km)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {timeText(data!.distance_km)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                      {yen(data!.fares.etc)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {yen(data!.fares.normal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex flex-col gap-2">
          <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
            {hub.name}IC（{hub.route_name}・{hub.area}）から主要ICまでの、普通車の高速料金一覧です。
            ETC料金・通常料金・距離・所要時間の目安を、近い順に並べています。
            区間名を押すと深夜割引・休日割引やガソリン代まで確認できます。
          </p>
          <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-500">
            普通車／平日昼間／税込。{pairsFetchedDate && <>{pairsFetchedDate}時点の料金データ。</>}
            出典：各道路会社が公表する料金表をもとに算出（
            <Link href="/about/" className="font-bold text-primary hover:underline">算出方法</Link>
            ）。
          </p>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
            {hub.name}ICは{hub.route_name}（{hub.area}）のインターチェンジです。
            主要IC{rows.length}か所への料金を掲載しています。
            {cheapest && (
              <>
                一番安いのは{cheapest.hub.name}ICでETC {yen(cheapest.data!.fares.etc)}、
              </>
            )}
            {farthest && (
              <>
                一番遠いのは{farthest.hub.name}IC（{kmText(farthest.data!.distance_km)}）で
                ETC {yen(farthest.data!.fares.etc)}です。
              </>
            )}
            {sameRoute.length > 0 && (
              <>
                同じ{hub.route_name}の主要ICは
                {sameRoute.map((h, i) => (
                  <span key={h.slug}>
                    {i > 0 && "・"}
                    <Link href={`/ic/${h.slug}/`} className="font-bold text-primary hover:underline">
                      {h.name}IC
                    </Link>
                  </span>
                ))}
                です。
              </>
            )}
          </p>
          {nearby.length > 0 && (
            <p className="mt-2 text-sm text-slate-600">
              近くのIC：
              {nearby.map((r, i) => (
                <span key={r.hub.slug}>
                  {i > 0 && " ／ "}
                  <Link
                    href={`/route/${pairSlug(slug, r.hub.slug)}/`}
                    className="font-bold text-primary hover:underline"
                  >
                    {r.hub.name}IC（{kmText(r.data!.distance_km)}・ETC {yen(r.data!.fares.etc)}）
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
        <p className="text-xs leading-relaxed text-slate-500">
          ※料金は普通車の目安です。実際の料金は走行経路や割引の適用条件によって変わる場合があります。
          正確な情報は各道路事業者の公式サイトをご確認ください。
        </p>
      </main>

      <SiteFooter />
    </div>
  )
}
