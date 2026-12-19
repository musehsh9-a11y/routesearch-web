import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight } from "lucide-react"

import { SITE_URL } from "@/app/layout"
import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import { hubBySlug, hubs, kmText, pairKey, pairSlug, pairs, timeText, yen } from "@/lib/pairs"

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
  const title = `${hub.name}IC 高速料金一覧｜主要ICへのETC・通常料金`
  const description = `${hub.name}IC（${hub.route_name}）から主要ICまでの高速料金一覧。普通車のETC料金・通常料金・深夜割引・休日割引、距離、所要時間の目安をまとめています。`
  return {
    title,
    description,
    alternates: { canonical: `/ic/${slug}/` },
    openGraph: { title, description, url: `/ic/${slug}/`, type: "website" },
    twitter: { card: "summary_large_image", title, description },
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

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "高速料金計算", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "IC一覧", item: `${SITE_URL}/ic/` },
      { "@type": "ListItem", position: 3, name: `${hub.name}IC`, item: `${SITE_URL}/ic/${slug}/` },
    ],
  }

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
          <Link href="/ic/" className="hover:text-primary">IC一覧</Link>
          <ChevronRight className="size-3.5" />
          <span aria-current="page">{hub.name}IC</span>
        </nav>

        <div className="px-1 pt-1">
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-900">
            {hub.name}ICの高速料金一覧
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            {hub.name}IC（{hub.route_name}・{hub.area}）から主要ICまでの、普通車の高速料金一覧です。
            ETC料金・通常料金・距離・所要時間の目安を、近い順に並べています。
            区間名を押すと深夜割引・休日割引やガソリン代まで確認できます。
          </p>
        </div>

        <section aria-label="料金一覧" className="flex flex-col gap-2 pt-2">
          <SectionTitle>{hub.name}ICから主要ICへ（普通車）</SectionTitle>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-[20px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            {rows.map(({ hub: h, data }) => (
              <Link
                key={h.slug}
                href={`/route/${pairSlug(slug, h.slug)}/`}
                className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50 active:bg-slate-100"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-slate-800">
                    {hub.name}IC → {h.name}IC
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {h.route_name}・{kmText(data!.distance_km)}・{timeText(data!.distance_km)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[15px] font-bold tabular-nums text-slate-800">
                    ETC {yen(data!.fares.etc)}
                  </span>
                  <span className="block text-xs tabular-nums text-slate-500">
                    通常 {yen(data!.fares.normal)}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-slate-300" />
              </Link>
            ))}
          </div>
        </section>

        <p className="px-1 pt-2 text-xs leading-relaxed text-slate-500">
          ※料金は普通車の目安です。実際の料金は走行経路や割引の適用条件によって変わる場合があります。
          正確な情報は各道路事業者の公式サイトをご確認ください。
        </p>
      </main>

      <SiteFooter />
    </div>
  )
}
