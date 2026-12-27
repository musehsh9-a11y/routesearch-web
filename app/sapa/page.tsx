import type { Metadata } from "next"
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
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 pb-12 pt-5">
        <SapaIndex routes={routes} items={items} />
      </main>
      <SiteFooter />
    </div>
  )
}
