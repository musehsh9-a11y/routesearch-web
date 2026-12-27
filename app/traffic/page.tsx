import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight } from "lucide-react"

import { SiteFooter, SiteHeader } from "@/components/site-shell"
import { TrafficApp } from "@/components/traffic-app"

const TITLE = "高速道路 通行止め・渋滞マップ"
const DESCRIPTION =
  "全国の高速道路の通行止め・渋滞・車線規制・冬用タイヤ規制を地図と一覧で表示します。5分ごとに更新。拡大するとIC・SA・PAも表示されます。"

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/traffic/" },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    url: "/traffic/",
    siteName: "高速料金計算",
    title: `${TITLE}｜高速料金計算`,
    description: DESCRIPTION,
    images: [
      {
        url: "/traffic-ogp.png",
        width: 1200,
        height: 630,
        alt: "高速道路 通行止め・渋滞マップ",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE}｜高速料金計算`,
    description: DESCRIPTION,
    images: ["/traffic-ogp.png"],
  },
  // 公開判断（規約面）が済むまで検索エンジンに出さない
  robots: { index: false, follow: false },
}

export default function TrafficPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} />
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 pb-12 pt-5">
        <div>
          <nav
            aria-label="パンくず"
            className="flex flex-wrap items-center gap-1 text-xs text-slate-500"
          >
            <Link href="/" className="hover:text-primary hover:underline">
              高速料金計算
            </Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">通行止め・渋滞マップ</span>
          </nav>
          <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-[#0f2a52] sm:text-2xl">
            高速道路 通行止め・渋滞マップ
          </h1>
        </div>
        <TrafficApp />
      </main>
      <SiteFooter />
    </div>
  )
}
