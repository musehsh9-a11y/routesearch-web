"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ChevronRight, Search } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"

// 主要6設備（地図のSA・PAモードと同じ並び）。maskのビット順と対応。
export const SAPA_INDEX_FACILITIES = [
  "給油",
  "EV充電",
  "シャワー",
  "24時間食事",
  "ドッグラン",
  "宿泊",
] as const

// サーバー側で軽量化した1件分:
// [slug, 名前, 方向, 路線index, 駐車台数合計(null=不明), 店舗・施設件数, 設備mask]
export type SapaIndexItem = [
  string,
  string,
  string | null,
  number,
  number | null,
  number,
  number,
]

export function SapaIndex({
  routes,
  items,
}: {
  routes: string[]
  items: SapaIndexItem[]
}) {
  const [route, setRoute] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [facility, setFacility] = useState<number | null>(null)
  const [direction, setDirection] = useState<string | null>(null)

  // URLクエリ ?route= から復元（静的書き出しのためマウント時に読む）
  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get("route")
    if (r && routes.includes(r)) setRoute(r)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectRoute = (r: string | null) => {
    setRoute(r)
    setFacility(null)
    setDirection(null)
    const url = r ? `?route=${encodeURIComponent(r)}` : window.location.pathname
    window.history.replaceState(null, "", url)
    window.scrollTo({ top: 0 })
  }

  const counts = useMemo(() => {
    const c = new Array<number>(routes.length).fill(0)
    for (const it of items) c[it[3]]++
    return c
  }, [routes, items])

  if (!route) {
    const q = query.trim()
    const shown = routes
      .map((name, i) => ({ name, count: counts[i] }))
      .filter(({ name }) => !q || name.includes(q))
    return (
      <div className="flex flex-col gap-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="路線名で探す（例: 東名、中央、首都高）"
            aria-label="路線名で探す"
            className="h-11 bg-white pl-9"
          />
        </div>
        <p className="text-sm text-muted-foreground">
          路線を選ぶと、その道のSA・PAをカードで表示します（全{routes.length}
          路線・{items.length}か所）。
        </p>
        {shown.length === 0 ? (
          <p className="rounded-md border border-border bg-white px-4 py-3 text-sm text-muted-foreground">
            「{q}」に合う路線がありません。
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {shown.map(({ name, count }) => (
              <Button
                key={name}
                variant="outline"
                className="h-12 justify-between bg-white px-4"
                onClick={() => selectRoute(name)}
              >
                <span className="min-w-0 truncate font-bold">{name}</span>
                <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                  {count}か所
                  <ChevronRight />
                </span>
              </Button>
            ))}
          </div>
        )}
      </div>
    )
  }

  const routeIdx = routes.indexOf(route)
  const inRoute = items.filter((it) => it[3] === routeIdx)
  const directions = [
    ...new Set(inRoute.map((it) => it[2]).filter((d): d is string => !!d)),
  ]
  const list = inRoute.filter(
    (it) =>
      (facility === null || (it[6] & (1 << facility)) !== 0) &&
      (direction === null || it[2] === direction),
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          className="bg-white"
          onClick={() => selectRoute(null)}
        >
          <ArrowLeft data-icon="inline-start" />
          路線を選び直す
        </Button>
        <h2 className="min-w-0 break-words text-lg font-bold text-foreground">
          {route}
          <span className="ml-2 text-sm font-semibold text-muted-foreground">
            {inRoute.length}か所
          </span>
        </h2>
      </div>

      <div
        className="flex gap-1.5 overflow-x-auto pb-1"
        role="group"
        aria-label="設備で絞り込み"
      >
        {SAPA_INDEX_FACILITIES.map((label, i) => (
          <Button
            key={label}
            size="sm"
            variant={facility === i ? "default" : "outline"}
            aria-pressed={facility === i}
            className={
              facility === i ? "shrink-0 rounded-full" : "shrink-0 rounded-full bg-white"
            }
            onClick={() => setFacility(facility === i ? null : i)}
          >
            {label}
          </Button>
        ))}
      </div>

      {directions.length > 1 && (
        <div
          className="flex gap-1.5 overflow-x-auto pb-1"
          role="group"
          aria-label="方向で絞り込み"
        >
          <Button
            size="sm"
            variant={direction === null ? "default" : "outline"}
            aria-pressed={direction === null}
            className={
              direction === null
                ? "shrink-0 rounded-full"
                : "shrink-0 rounded-full bg-white"
            }
            onClick={() => setDirection(null)}
          >
            両方向
          </Button>
          {directions.map((d) => (
            <Button
              key={d}
              size="sm"
              variant={direction === d ? "default" : "outline"}
              aria-pressed={direction === d}
              className={
                direction === d
                  ? "shrink-0 rounded-full"
                  : "shrink-0 rounded-full bg-white"
              }
              onClick={() => setDirection(d)}
            >
              {d}
            </Button>
          ))}
        </div>
      )}

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {list.length}か所
        {facility !== null && `（${SAPA_INDEX_FACILITIES[facility]}あり）`}
        {direction && `（${direction}）`}
      </p>

      {list.length === 0 ? (
        <p className="rounded-md border border-border bg-white px-4 py-3 text-sm text-muted-foreground">
          条件に合うSA・PAがありません。絞り込みを外してみてください。
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {list.map(([slug, name, dir, , parking, shops, mask]) => (
            <Link key={slug} href={`/sapa/${slug}/`} className="min-w-0">
              <Card className="h-full py-0 transition-colors hover:border-primary">
                <CardContent className="flex flex-col gap-1.5 px-4 py-3">
                  <span className="break-words font-bold text-foreground [overflow-wrap:anywhere]">
                    {name}
                    {dir && (
                      <span className="ml-1 text-sm font-semibold text-muted-foreground">
                        （{dir}）
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {parking !== null
                      ? `駐車${parking.toLocaleString()}台`
                      : "駐車台数不明"}
                    {" ・ "}
                    {shops > 0 ? `店舗・施設${shops}件` : "店舗情報なし"}
                  </span>
                  {mask !== 0 && (
                    <span className="flex flex-wrap gap-1 pt-0.5">
                      {SAPA_INDEX_FACILITIES.map(
                        (label, i) =>
                          (mask & (1 << i)) !== 0 && (
                            <Badge
                              key={label}
                              variant="outline"
                              className="border-primary font-bold text-primary"
                            >
                              {label}
                            </Badge>
                          ),
                      )}
                    </span>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
