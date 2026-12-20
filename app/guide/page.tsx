import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight } from "lucide-react"

import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import { guides } from "@/lib/guides"

export const metadata: Metadata = {
  title: "ETC割引・高速料金の解説記事一覧",
  description:
    "深夜割引・休日割引などのETC割引、高速料金の計算方法、車種区分の違いを解説する記事一覧です。",
  alternates: { canonical: "/guide/" },
}

export default function GuideIndexPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} />
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-12 pt-5">
        <div>
          <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
            <Link href="/" className="hover:text-primary hover:underline">高速料金計算</Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">解説記事</span>
          </nav>
          <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-[#0f2a52] sm:text-2xl">
            ETC割引・高速料金の解説記事
          </h1>
        </div>
        <section aria-label="記事一覧" className="flex flex-col gap-3">
          <SectionTitle>記事一覧</SectionTitle>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-md border border-slate-200 bg-white">
            {guides.map((g) => (
              <Link key={g.slug} href={`/guide/${g.slug}/`} className="block px-4 py-4 transition-colors hover:bg-blue-50/60">
                <span className="block text-[15px] font-bold text-slate-800">{g.title}</span>
                <span className="mt-1 block text-sm leading-relaxed text-slate-600">{g.description}</span>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
