import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight } from "lucide-react"

import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import { sapaByRoute, sapaList, sapaTitle } from "@/lib/sapa"

export const metadata: Metadata = {
  title: { absolute: "SA・PA一覧｜高速料金計算" },
  description:
    "全国のサービスエリア・パーキングエリアの設備、駐車台数、店舗と営業時間の一覧です。",
  alternates: { canonical: "/sapa/" },
  // いったん検索に出さない（2026-12-28決定）
  robots: { index: false, follow: false },
}

export default function SapaIndexPage() {
  const groups = sapaByRoute()
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} />
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-12 pt-5">
        <div>
          <nav
            aria-label="パンくず"
            className="flex flex-wrap items-center gap-1 text-xs text-slate-500"
          >
            <Link href="/" className="hover:text-primary hover:underline">
              高速料金計算
            </Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">SA・PA一覧</span>
          </nav>
          <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-[#0f2a52] sm:text-2xl">
            SA・PA一覧
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
            全国{sapaList.length}か所（上下線別）のサービスエリア・パーキングエリアを路線別に並べています。
            各ページで設備・駐車台数・店舗と営業時間を確認できます。
          </p>
        </div>

        {groups.map(({ route, items }) => (
          <section key={route} aria-label={route} className="flex flex-col gap-3">
            <SectionTitle>
              {route}（{items.length}か所）
            </SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              {items.map((s) => (
                <Link
                  key={s.slug}
                  href={`/sapa/${s.slug}/`}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-semibold text-slate-700 hover:border-[#166534] hover:text-[#166534]"
                >
                  {sapaTitle(s)}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  )
}
