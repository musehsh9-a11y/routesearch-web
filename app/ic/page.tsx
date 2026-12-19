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
  },
}

export default function IcIndexPage() {
  const areas = [...new Set(hubs.map((h) => h.area))]
  return (
    <div className="min-h-svh bg-[#f2f2f7]">
      <SiteHeader />
      <main className="mx-auto flex max-w-[680px] flex-col gap-6 px-4 pb-8 pt-5">
        <div className="px-1">
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-900">
            IC一覧
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            全国の主要インターチェンジ（IC）ごとの高速料金一覧です。
            ICを選ぶと、主要ICへのETC料金・通常料金・距離・所要時間を確認できます。
          </p>
        </div>
        {areas.map((area) => (
          <section key={area} aria-label={area} className="flex flex-col gap-2">
            <SectionTitle>{area}</SectionTitle>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-[20px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
              {hubs
                .filter((h) => h.area === area)
                .map((h) => (
                  <ListRow
                    key={h.slug}
                    href={`/ic/${h.slug}/`}
                    title={`${h.name}IC`}
                    sub={h.route_name}
                  />
                ))}
            </div>
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  )
}
