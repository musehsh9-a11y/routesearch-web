import type { Metadata, Viewport } from "next"
import { Noto_Sans_JP } from "next/font/google"

import "./globals.css"
import { cn } from "@/lib/utils"
import { GoogleAnalytics } from "@/components/google-analytics"
import { WebVitals } from "@/components/web-vitals"
import { ClickTracking } from "@/components/click-tracking"

const notoSansJp = Noto_Sans_JP({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "700", "800"],
})

export const SITE_URL = "https://kosoku-ryokin.com"
const TITLE = "高速料金計算｜ETC・通常料金とガソリン代をまとめて計算"
const DESCRIPTION =
  "出発ICと到着ICを選ぶだけで、高速道路のETC料金・通常料金・深夜割引・休日割引、距離、ガソリン代、合計金額、一人あたりの割り勘までまとめて計算できる無料ツールです。経由地、車種（軽自動車〜特大車）、出発日時にも対応。"

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s｜高速料金計算" },
  description: DESCRIPTION,
  keywords: [
    "高速料金計算",
    "高速料金",
    "ETC料金",
    "高速道路 料金",
    "深夜割引",
    "休日割引",
    "ガソリン代計算",
    "ドライブ 費用",
    "割り勘",
    "NEXCO",
    "首都高速",
    "阪神高速",
  ],
  authors: [{ name: "高速料金計算" }],
  creator: "高速料金計算",
  publisher: "高速料金計算",
  category: "travel",
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    url: "/",
    siteName: "高速料金計算",
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
  verification: {
    google: [
      "0OnauVIoTRrsTmb9rJV4Cn6W5sxJzr5vcSLOWSkfdjA",
      "lxs8aaX0aoyD7Qhj3N1m6_vgHLiQm9zg6pTPWtG142g",
    ],
  },
  formatDetection: { telephone: false, address: false, email: false },
  appleWebApp: { capable: true, title: "高速料金計算" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563eb",
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja" className={cn("antialiased", "font-sans", notoSansJp.variable)}>
      <body>
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1068770674982885"
          crossOrigin="anonymous"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  name: "高速料金計算",
                  url: SITE_URL,
                  inLanguage: "ja",
                  publisher: { "@id": `${SITE_URL}/#organization` },
                },
                {
                  "@type": "Organization",
                  "@id": `${SITE_URL}/#organization`,
                  name: "高速料金計算",
                  url: SITE_URL,
                  email: "support@kosoku-ryokin.com",
                },
              ],
            }),
          }}
        />
        {children}
        <GoogleAnalytics />
        <WebVitals />
        <ClickTracking />
      </body>
    </html>
  )
}
