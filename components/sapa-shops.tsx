"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { shopGroups, type ShopGroup, type SapaShop } from "@/lib/sapa"

const FILTERS: ("全部" | ShopGroup)[] = [
  "全部",
  "食事",
  "お土産・売店",
  "24時間",
  "その他施設",
]

export function SapaShops({ shops }: { shops: SapaShop[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("全部")
  if (shops.length === 0) {
    return (
      <p className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        店舗・施設の情報は公式サイトに掲載されていません。下の公式ページでご確認ください。
      </p>
    )
  }
  const available = FILTERS.filter(
    (f) => f === "全部" || shops.some((s) => shopGroups(s).includes(f)),
  )
  const list =
    filter === "全部"
      ? shops
      : shops.filter((s) => shopGroups(s).includes(filter))
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="店舗の絞り込み">
        {available.map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? "default" : "outline"}
            aria-pressed={filter === f}
            className={
              filter === f
                ? "shrink-0 rounded-full"
                : "shrink-0 rounded-full bg-white"
            }
            onClick={() => setFilter(f)}
          >
            {f}
          </Button>
        ))}
      </div>
      <div className="rounded-md border border-slate-200 bg-white px-4">
        {list.map((s, i) => (
          <div
            key={`${s.name}-${i}`}
            className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-2.5 last:border-b-0"
          >
            <div className="min-w-0">
              <span className="break-words text-sm font-bold text-slate-800 [overflow-wrap:anywhere]">{s.name}</span>
              {s.category && (
                <span className="block text-[11px] text-slate-500">{s.category}</span>
              )}
            </div>
            {s.hours && (
              <span className="min-w-0 max-w-[58%] break-words text-right text-sm font-semibold tabular-nums text-slate-700 [overflow-wrap:anywhere]">
                {s.hours}
                {s.hours.includes("24時間") && (
                  <span className="block text-[11px] font-bold text-primary">
                    深夜も営業
                  </span>
                )}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
