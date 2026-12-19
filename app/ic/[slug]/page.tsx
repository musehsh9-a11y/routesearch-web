import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, Route } from "lucide-react"

import { SITE_URL } from "@/app/layout"
import { Badge } from "@/components/ui/badge"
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
          <Link href="/ic/" className="hover:text-primary">IC一覧</Link>
          <ChevronRight className="size-3.5" />
          <span aria-current="page">{hub.name}IC</span>
        </nav>

        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">
              {hub.name}ICの高速料金一覧
            </h1>
            <Badge variant="secondary">{hub.route_name}</Badge>
            <Badge variant="outline">{hub.area}</Badge>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            {hub.name}IC（{hub.route_name}）から主要ICまでの、普通車の高速料金一覧です。
            ETC料金・通常料金・距離・所要時間の目安を、近い順に並べています。
            区間名を押すと深夜割引・休日割引やガソリン代まで確認できます。
          </p>
        </section>

        <section className="overflow-hidden rounded-2xl border bg-card shadow-lg shadow-primary/5">
          <h2 className="flex items-center gap-2 border-b bg-primary/[0.04] px-5 py-4 font-extrabold">
            <Route className="text-primary" /> {hub.name}ICから主要ICへ（普通車）
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="px-5 py-3 font-medium">行き先</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">ETC料金</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">通常料金</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">距離</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">所要時間</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ hub: h, data }) => (
                  <tr key={h.slug} className="border-b last:border-0 hover:bg-accent/50">
                    <th scope="row" className="px-5 py-3 text-left font-medium">
                      <Link href={`/route/${pairSlug(slug, h.slug)}/`} className="hover:text-primary">
                        {hub.name}IC → {h.name}IC
                      </Link>
                      <span className="block text-xs font-normal text-muted-foreground">
                        {h.route_name}
                      </span>
                    </th>
                    <td className="px-3 py-3 text-right font-extrabold tabular-nums text-primary">
                      {yen(data!.fares.etc)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{yen(data!.fares.normal)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{kmText(data!.distance_km)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{timeText(data!.distance_km)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <p className="text-xs leading-relaxed text-muted-foreground">
          ※料金は普通車の目安です。実際の料金は走行経路や割引の適用条件によって変わる場合があります。
          正確な情報は各道路事業者の公式サイトをご確認ください。
        </p>
      </main>
    </div>
  )
}
