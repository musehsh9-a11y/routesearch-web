import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight } from "lucide-react"

import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import { cities, cityBySlug, cityPairs } from "@/lib/cities"
import { hubBySlug } from "@/lib/pairs"

export const metadata: Metadata = {
  title: "都市別 高速料金｜東京・大阪・名古屋・京都から車で行くといくら？",
  description:
    "東京・大阪・名古屋・京都を起点に、高速道路の料金を都市別にまとめました。ETC料金にガソリン代を足した合計、往復合計、割り勘の目安が分かります。",
  alternates: { canonical: "/city/" },
}

export default function CityIndexPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} />
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-12 pt-5">
        <div>
          <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
            <Link href="/" className="hover:text-primary hover:underline">高速料金計算</Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">都市別料金</span>
          </nav>
          <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-[#0f2a52] sm:text-2xl">
            都市別の高速料金
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
            IC名が分からなくても、都市名から高速料金の目安を確認できます。
            ETC料金だけでなく、ガソリン代込みの合計・往復合計・割り勘までまとめています。
          </p>
        </div>

        <section aria-label="都市発一覧" className="flex flex-col gap-3">
          <SectionTitle>都市発の料金一覧</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {cities.map((c) => (
              <Link
                key={c.slug}
                href={`/city/${c.slug}/`}
                className="rounded-md border border-slate-200 bg-white px-4 py-4 transition-colors hover:bg-blue-50/60"
              >
                <span className="block text-base font-bold text-[#0f2a52]">{c.name}発 高速料金一覧</span>
                <span className="mt-1 block text-sm text-slate-600">
                  代表IC：{hubBySlug.get(c.hub)?.name}IC（{hubBySlug.get(c.hub)?.route_name}）
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-label="都市間料金" className="flex flex-col gap-3">
          <SectionTitle>都市間は車で行くといくら？</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {cityPairs.map((c) => (
              <Link
                key={c.slug}
                href={`/city/${c.slug}/`}
                className="rounded-md border border-slate-200 bg-white px-4 py-4 transition-colors hover:bg-blue-50/60"
              >
                <span className="block text-base font-bold text-[#0f2a52]">
                  {cityBySlug.get(c.from)?.name}〜{cityBySlug.get(c.to)?.name} 高速料金
                </span>
                <span className="mt-1 block text-sm text-slate-600">往復・ガソリン代込み・割り勘の目安</span>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
