"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ChevronRight, Search } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"

// 施設名の表示用略記（検索は正式名のまま）
const sapaShortName = (name: string) =>
  name.replaceAll("サービスエリア", "SA").replaceAll("パーキングエリア", "PA")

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
          <p className="mt-2 text-sm text-muted-foreground">
            全国{items.length}か所（上下線別）。路線を選んでください。
          </p>
        </div>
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

  const chip = (active: boolean) =>
    active
      ? "shrink-0 rounded-full"
      : "shrink-0 rounded-full bg-white"

  return (
    <div className="flex flex-col gap-3">
      <nav
        aria-label="パンくず"
        className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
      >
        <Link href="/" className="hover:text-primary hover:underline">
          高速料金計算
        </Link>
        <ChevronRight className="size-3.5" />
        <button
          type="button"
          className="hover:text-primary hover:underline"
          onClick={() => selectRoute(null)}
        >
          SA・PA
        </button>
        <ChevronRight className="size-3.5" />
        <span aria-current="page" className="break-words [overflow-wrap:anywhere]">
          {route}
        </span>
      </nav>
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 truncate text-[19px] font-extrabold text-foreground">
          {route}
        </h2>
        <span
          className="shrink-0 text-sm text-muted-foreground"
          aria-live="polite"
        >
          {list.length}か所
        </span>
      </div>

      <div
        className="flex gap-1.5 overflow-x-auto pb-1"
        role="group"
        aria-label="絞り込み"
      >
        {directions.length > 1 && (
          <>
            <Button
              size="sm"
              variant={direction === null ? "default" : "outline"}
              aria-pressed={direction === null}
              className={chip(direction === null)}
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
                className={chip(direction === d)}
                onClick={() => setDirection(d)}
              >
                {d}
              </Button>
            ))}
            <span className="my-1 w-px shrink-0 bg-border" aria-hidden />
          </>
        )}
        {SAPA_INDEX_FACILITIES.map((label, i) => (
          <Button
            key={label}
            size="sm"
            variant={facility === i ? "default" : "outline"}
            aria-pressed={facility === i}
            className={chip(facility === i)}
            onClick={() => setFacility(facility === i ? null : i)}
          >
            {label}
          </Button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="rounded-md border border-border bg-white px-4 py-3 text-sm text-muted-foreground">
          条件に合うSA・PAがありません。絞り込みを外してみてください。
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {list.map(([slug, name, dir, , parking, shops, mask]) => (
            <Link key={slug} href={`/sapa/${slug}/`} className="min-w-0">
              <Card className="h-full rounded-xl py-0 transition-colors hover:border-primary">
                <CardContent className="flex flex-col gap-1.5 px-3.5 py-3">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 break-words text-[17px] font-extrabold text-foreground [overflow-wrap:anywhere]">
                      {sapaShortName(name)}
                      {dir && (
                        <span className="ml-1.5 text-[13px] font-bold text-primary">
                          {dir}
                        </span>
                      )}
                    </span>
                    {parking !== null ? (
                      <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-foreground">
                        {parking.toLocaleString()}
                        <span className="text-xs font-normal text-muted-foreground">
                          台
                        </span>
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        駐車台数不明
                      </span>
                    )}
                  </span>
                  {(mask !== 0 || shops > 0) && (
                    <span className="flex flex-wrap items-center gap-1">
                      {SAPA_INDEX_FACILITIES.map(
                        (label, i) =>
                          (mask & (1 << i)) !== 0 && (
                            <Badge
                              key={label}
                              variant="secondary"
                              className="border-0 bg-primary/10 text-[11px] font-bold text-primary"
                            >
                              {label}
                            </Badge>
                          ),
                      )}
                      {shops > 0 && (
                        <span className="ml-auto text-xs text-muted-foreground">
                          店舗{shops}件
                        </span>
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
