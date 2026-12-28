import type { Metadata } from "next"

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
}

export default function TrafficPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      {/* アプリ埋め込み（?app=1）ではヘッダー・フッターを隠す */}
      <div className="app-mode-hide">
        <SiteHeader showAppBanner={false} />
      </div>
      <main className="traffic-main mx-auto flex max-w-5xl flex-col gap-4 px-4 pb-12 pt-3">
        <TrafficApp />
      </main>
      <div className="app-mode-hide">
        <SiteFooter />
      </div>
    </div>
  )
}
