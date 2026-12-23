import type { Metadata } from "next"

import { hubs } from "@/lib/pairs"
import { ListRow, SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"

export const metadata: Metadata = {
  title: "IC一覧｜主要インターチェンジの高速料金",
  description:
    "全国の主要IC（インターチェンジ）ごとの高速料金一覧。ICを選ぶと、主要ICへのETC料金・通常料金・距離・所要時間を確認できます。",
  alternates: { canonical: "/ic/" },
  openGraph: {
    title: "IC一覧｜主要インターチェンジの高速料金",
    description:
      "全国の主要ICごとの高速料金一覧。ETC料金・通常料金・距離・所要時間を確認できます。",
    url: "/ic/",
    type: "website",
    images: ["/opengraph-image"],
  },
}

export default function IcIndexPage() {
  const areas = [...new Set(hubs.map((h) => h.area))]
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} />
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-12 pt-5">
        <div>
          <h1 className="border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-[#0f2a52] sm:text-2xl">
            IC一覧
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
            全国の主要インターチェンジ（IC）ごとの高速料金一覧です。
            ICを選ぶと、主要ICへのETC料金・通常料金・距離・所要時間を確認できます。
          </p>
        </div>
        {areas.map((area) => (
          <section key={area} aria-label={area} className="flex flex-col gap-3">
            <SectionTitle>{area}</SectionTitle>
            <div className="grid overflow-hidden rounded-md border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-3">
              {hubs
                .filter((h) => h.area === area)
                .map((h) => (
                  <div key={h.slug} className="border-b border-slate-100 lg:border-r">
                    <ListRow href={`/ic/${h.slug}/`} title={`${h.name}IC`} sub={h.route_name} />
                  </div>
                ))}
            </div>
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  )
}
