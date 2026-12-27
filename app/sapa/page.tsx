import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight } from "lucide-react"

import { SapaIndex, type SapaIndexItem } from "@/components/sapa-index"
import { SiteFooter, SiteHeader } from "@/components/site-shell"
import { sapaByRoute } from "@/lib/sapa"

export const metadata: Metadata = {
  title: { absolute: "SA・PA一覧｜高速料金計算" },
  description:
    "全国のサービスエリア・パーキングエリアの設備、駐車台数、店舗と営業時間の一覧です。",
  alternates: { canonical: "/sapa/" },
  // いったん検索に出さない（2026-12-28決定）
  robots: { index: false, follow: false },
}

// 主要6設備のビット順は components/sapa-index.tsx の SAPA_INDEX_FACILITIES と対応
const FACILITY_KEYS = [
  "fuel",
  "ev",
  "shower",
  "food24h",
  "dog_run",
  "lodging",
] as const

export default function SapaIndexPage() {
  const groups = sapaByRoute()
  const routes = groups.map((g) => g.route)
  // クライアントへは軽量なタプルだけ渡す（data/sapa.json 全体は入れない）
  const items: SapaIndexItem[] = groups.flatMap(({ items }, routeIdx) =>
    items.map((s) => {
      const { large, small } = s.parking
      const parking =
        large === null && small === null ? null : (large ?? 0) + (small ?? 0)
      const mask = FACILITY_KEYS.reduce(
        (m, key, i) => (s.facilities[key] === true ? m | (1 << i) : m),
        0,
      )
      return [
        s.slug,
        s.name,
        s.direction,
        routeIdx,
        parking,
        s.shops.length,
        mask,
      ] satisfies SapaIndexItem
    }),
  )

  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} />
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 pb-12 pt-5">
        <div>
          <nav
            aria-label="パンくず"
            className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
          >
            <Link href="/" className="hover:text-primary hover:underline">
              高速料金計算
            </Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">SA・PA一覧</span>
          </nav>
          <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-foreground sm:text-2xl">
            SA・PA一覧
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            全国{items.length}
            か所（上下線別）のサービスエリア・パーキングエリア。まず路線を選んでください。
            各ページで設備・駐車台数・店舗と営業時間を確認できます。
          </p>
        </div>

        <SapaIndex routes={routes} items={items} />
      </main>
      <SiteFooter />
    </div>
  )
}
