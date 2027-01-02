"use client"

// 高速道路 通行止め・渋滞マップ（/traffic/）
// 構成はドラとらの地図画面を参考（地図＋一覧、規制アイコン、SA・PA・IC表示）。
// 見た目はメインサイトの本物shadcn/uiコンポーネントを使う。公式アイコン等の流用はなし。
// データ: kosoku-traffic-watch Worker の /api/traffic（5分cron取得分）。
// 路線・IC・SA/PAの静的データ: /traffic-map-data.json（RouteSearchノード＋OSM照合）。

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import {
  AlertTriangle,
  ArrowUpDown,
  Bell,
  BellRing,
  Info,
  Loader2,
  LocateFixed,
  Search,
  Star,
  X,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  FareResultView,
  type FareViewData,
} from "@/components/fare-result-view"
import { SectionTitle } from "@/components/site-shell"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { track } from "@/lib/analytics"

const API_URL = "https://kosoku-traffic-watch.musehsh9.workers.dev/api/traffic"
// SA・PA駐車場の満空（センサー設置116件のみ。取得失敗時は表示なしで従来どおり）
const PARKING_API_URL =
  "https://kosoku-traffic-watch.musehsh9.workers.dev/api/sapa-parking"
type ParkingStatus = { code: string; label: string | null }
type ParkingItem = {
  road: string | null
  direction: string | null
  name: string | null
  type: string | null
  overall: ParkingStatus
  small: ParkingStatus
  large: ParkingStatus
  point: { lon: number; lat: number } | null
  updated_at: string | null
}
const PARKING_COLOR: Record<string, string> = {
  空: "#2e9e4f",
  混雑: "#ef8f00",
  満車: "#d32f2f",
}
// ピンの枠色。中身はSA青・PA紫のまま、空は枠なし（白枠）で普段どおり
const PARKING_RING: Record<string, string> = {
  混雑: "#ef8f00",
  満車: "#d32f2f",
}

// 楽天トラベル アフィリエイトバナー。楽天の規約によりHTMLは改変禁止のため、
// 属性・URL・サイズを一切変えずそのまま出力する（幅の制御は外側ラッパー側で行う）。
const RAKUTEN_TRAVEL_BANNER_HTML =
  '<a href="https://hb.afl.rakuten.co.jp/hsc/5baf6f52.3c9f3073.5baf4efb.2ebef188/?link_type=pict&ut=eyJwYWdlIjoic2hvcCIsInR5cGUiOiJwaWN0IiwiY29sIjoxLCJjYXQiOiIxIiwiYmFuIjoyMTg4NjQ5LCJhbXAiOmZhbHNlfQ%3D%3D" target="_blank" rel="nofollow sponsored noopener" style="word-wrap:break-word;"><img src="https://hbb.afl.rakuten.co.jp/hsb/5baf6f52.3c9f3073.5baf4efb.2ebef188/?me_id=2100001&me_adv_id=2188649&t=pict" border="0" style="margin:2px" alt="" title=""></a>'

type Point = { lon: number; lat: number } | null
type Closure = {
  road: string
  direction?: string
  from_ic?: string | null
  to_ic?: string | null
  reason?: string
  from_point?: Point
  to_point?: Point
}
type Jam = {
  road: string
  direction?: string | null
  from_ic?: string | null
  to_ic?: string | null
  head_point_name?: string | null
  reason?: string | null
  distance_km?: number | null
  from_point?: Point
  to_point?: Point
}
type Restriction = Closure & { category: string; info_name?: string | null }
type TrafficData = {
  ok: boolean
  checked_at: string | null
  closures: Closure[]
  jams: Jam[]
  restrictions: Restriction[]
}
// SA・PA詳細: [路線, 設備ビットマスク, 駐車大型, 駐車小型, GS営業時間, 詳細ページURL]
// 生成: scripts/gen-traffic-sapa.py（設備は2026-12-26確認分）。
// 方向は座標照合で確実に特定できないため含めず、画面でも断定表示しない。
type SapaDetail = [
  string | null,
  number,
  number | null,
  number | null,
  string | null,
  string | null,
]
type SapaEntry = [number, number, string, string, SapaDetail | null]
// アプリ内詳細シート用（生成: scripts/gen-sapa-detail.py、元は data/sapa.json）。
// ポップアップの「詳細を見る」で遅延取得する。記載がない項目は null / 空。
type SapaDetailFull = {
  name: string
  type: string
  route: string
  direction: string | null
  prefecture: string
  address: string
  operator: string
  checked_date: string
  facilities: Record<string, boolean | string | null>
  fees: Record<string, string | number | null>
  parking: { large: number | null; small: number | null }
  prev_ic: { name: string | null; km: number | null }
  next_ic: { name: string | null; km: number | null }
  shops: [string | null, string | null, string | null][]
  neighbors: [string | null, string | null]
  prev_sapa?: { route: string; name: string; km: number | null }[]
  next_sapa?: { route: string; name: string; km: number | null }[]
  facility_hours?: Record<string, string | null>
}
type MapData = {
  network: { features: { geometry: { coordinates: [number, number][][] } }[] }
  nodes: [number, number, string][]
  sapa: SapaEntry[]
}

// 設備ビット順は scripts/gen-traffic-sapa.py の FACILITY_KEYS と一致させる
const SAPA_FACILITIES = [
  "給油",
  "EV充電",
  "シャワー",
  "24時間食事",
  "ドッグラン",
  "宿泊",
  "コンビニ",
  "レストラン",
  "24時間売店",
] as const
// フィルタチップ（先頭6設備）。風呂・ランドリーは不明データが多いため入れない
const SAPA_FILTERS = SAPA_FACILITIES.slice(0, 6)

// 施設名の表示用略記（データの正式名は変えない）
const sapaShortName = (name: string) =>
  name.replaceAll("サービスエリア", "SA").replaceAll("パーキングエリア", "PA")

const escapeHtml = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")

function sapaPopup(
  name: string,
  detail: SapaDetail | null,
  parkingItem?: ParkingItem | null
): string {
  const parkingLine = parkingItem?.overall.label
    ? `駐車場 <b style="color:${PARKING_COLOR[parkingItem.overall.label] ?? "#111"}">${escapeHtml(parkingItem.overall.label)}</b>` +
      `（小型 ${escapeHtml(parkingItem.small.label ?? "—")}・大型 ${escapeHtml(parkingItem.large.label ?? "—")}）` +
      (parkingItem.updated_at ? ` ${escapeHtml(parkingItem.updated_at.slice(11, 16))}時点` : "")
    : null
  if (!detail)
    return (
      `<b>${escapeHtml(sapaShortName(name))}</b>` +
      (parkingLine ? `<br>${parkingLine}` : "")
    )
  const [route, mask, parkingLarge, parkingSmall, gasHours, detailPath] =
    detail
  const facilities = SAPA_FACILITIES.filter((_, i) => mask & (1 << i))
  const lines = [`<b>${escapeHtml(sapaShortName(name))}</b>`]
  if (route) lines.push(escapeHtml(route))
  if (facilities.length > 0) lines.push(facilities.join("・"))
  const parking = [
    parkingLarge != null ? `大型${parkingLarge}台` : null,
    parkingSmall != null ? `小型${parkingSmall}台` : null,
  ].filter(Boolean)
  if (parking.length > 0) lines.push(`駐車 ${parking.join("・")}`)
  if (parkingLine) lines.push(parkingLine)
  if (gasHours) lines.push(`給油 ${escapeHtml(gasHours)}`)
  if (detailPath && detailPath.startsWith("/sapa/")) {
    if (isAppMode()) {
      // アプリ内ではWebの詳細ページへ遷移させず、詳細シートを開く
      const slug = decodeURIComponent(
        detailPath.replace(/^\/sapa\//, "").replace(/\/$/, "")
      )
      lines.push(
        `<button type="button" data-sapa-detail="${escapeHtml(slug)}" ` +
          `style="margin-top:6px;padding:6px 14px;border:0;border-radius:8px;` +
          `background:var(--primary);color:var(--primary-foreground);font-weight:700;font-size:13px">` +
          `詳細を見る</button>`
      )
    } else {
      lines.push(
        `<a href="${escapeHtml(encodeURI(detailPath))}">詳細を見る</a>`
      )
    }
  }
  return lines.join("<br>")
}

// 詳細シートの設備バッジ。Web版詳細ページ（lib/sapa.ts SAPA_FACILITY_BADGES）と
// 同じ項目・順序。key6 は false のとき「なし」も出す。
// lib/sapa.ts を直接 import すると sapa.json 全体がバンドルに入るためここに複製する。
const SAPA_DETAIL_FACILITIES: { key: string; label: string; key6?: boolean }[] = [
  { key: "fuel", label: "給油", key6: true },
  { key: "ev", label: "EV充電", key6: true },
  { key: "shower", label: "シャワー", key6: true },
  { key: "food24h", label: "24時間食事", key6: true },
  { key: "dog_run", label: "ドッグラン", key6: true },
  { key: "lodging", label: "宿泊", key6: true },
  { key: "convenience", label: "コンビニ" },
  { key: "food_court", label: "フードコート" },
  { key: "restaurant", label: "レストラン" },
  { key: "shop24h", label: "24時間売店" },
  { key: "baby_room", label: "ベビールーム" },
  { key: "toilet", label: "トイレ" },
]

type AppWatch = { road: string; fromIc: string; toIc: string }

// IC料金（appモードのみ）。料金ノードは /ic-nodes.json（計算機と共通）。
type FareIc = {
  node_id: string
  name: string
  route_name: string
  kind: string
  lat: number
  lon: number
  reading: string
}
const icDisplayName = (ic: FareIc) =>
  /(IC|JCT)$/.test(ic.name)
    ? ic.name
    : `${ic.name}${ic.kind === "smart_ic" || ic.kind === "sic" ? "スマートIC" : "IC"}`
const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    L?: any
    // アプリ埋め込み時のネイティブブリッジ（WKWebView）
    webkit?: {
      messageHandlers?: {
        kosokuApp?: { postMessage: (msg: unknown) => void }
      }
    }
    // ネイティブ側から登録済み区間を受け取る
    __kosokuSetWatches?: (watches: AppWatch[]) => void
  }
}

// アプリ埋め込み（?app=1）かどうか。詳細リンク等の出し分けに使う。
const isAppMode = () =>
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("app") === "1"

let leafletPromise: Promise<void> | null = null
function loadLeaflet(): Promise<void> {
  if (window.L) return Promise.resolve()
  if (!leafletPromise) {
    leafletPromise = new Promise((resolve, reject) => {
      const css = document.createElement("link")
      css.rel = "stylesheet"
      css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      document.head.appendChild(css)
      const js = document.createElement("script")
      js.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      js.onload = () => resolve()
      js.onerror = () => reject(new Error("leaflet load failed"))
      document.head.appendChild(js)
    })
  }
  return leafletPromise
}

const normRoad = (name: string) =>
  (name || "").replaceAll("自動車道", "道").replaceAll("　", " ").trim()
const normIc = (name?: string | null) =>
  (name || "").replaceAll("ＩＣ", "IC").replaceAll("ＪＣＴ", "JCT").trim()

function sectionText(c: Closure): string {
  if (c.from_ic && c.to_ic) return `${normIc(c.from_ic)} → ${normIc(c.to_ic)}`
  return normIc(c.to_ic || c.from_ic || "")
}

const RESTRICTION_LABEL: Record<string, string> = {
  lane_restriction: "車線規制",
  chain_restriction: "チェーン規制",
  winter_tire_restriction: "冬用タイヤ規制",
  speed_restriction: "速度規制",
  other_restriction: "規制",
}

// 規制アイコン（自作SVG。公式アイコンの流用なし）。
// 種類ごとに色と形を変え、地図・凡例・一覧で同じ絵を使う。
type RestrictionKind =
  | "lane_restriction"
  | "chain_restriction"
  | "winter_tire_restriction"
  | "speed_restriction"
  | "other_restriction"

function restrictionKind(c: Restriction): RestrictionKind {
  if (c.category === "lane_restriction") return "lane_restriction"
  if (c.category === "chain_restriction") return "chain_restriction"
  if (c.category === "winter_tire_restriction") return "winter_tire_restriction"
  if (c.category === "speed_restriction" || (c.info_name || "").includes("速度"))
    return "speed_restriction"
  return "other_restriction"
}

// SA・PAの意味色。IC・JCT（緑）と見分けるため青系にする
const SAPA_COLOR = { SA: "#2563eb", PA: "#7c3aed" } as const

const RESTRICTION_COLOR: Record<RestrictionKind, string> = {
  lane_restriction: "#d97706",
  chain_restriction: "#1d4ed8",
  winter_tire_restriction: "#0284c7",
  speed_restriction: "#dc2626",
  other_restriction: "#7c3aed",
}

// アイコン本体のSVG（24x24）。地図のdivIconとReact表示で共用する。
function restrictionSvg(kind: RestrictionKind): string {
  const bg = RESTRICTION_COLOR[kind]
  const frame = (inner: string, shape: "square" | "circle" | "triangle") => {
    const base =
      shape === "circle"
        ? `<circle cx="12" cy="12" r="10" fill="${bg}" stroke="#fff" stroke-width="2"/>`
        : shape === "triangle"
          ? `<path d="M12 2.5 L22 20.5 L2 20.5 Z" fill="${bg}" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`
          : `<rect x="2" y="2" width="20" height="20" rx="5" fill="${bg}" stroke="#fff" stroke-width="2"/>`
    return `<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))">${base}${inner}</svg>`
  }
  switch (kind) {
    case "lane_restriction":
      // 工事コーン
      return frame(
        '<path d="M12 5 L16.5 17 L7.5 17 Z" fill="#fff"/><rect x="9.6" y="10.5" width="4.8" height="2.2" fill="' +
          bg +
          '"/><rect x="6" y="17.5" width="12" height="2" rx="1" fill="#fff"/>',
        "square"
      )
    case "chain_restriction":
      // 鎖の輪2つ
      return frame(
        '<g fill="none" stroke="#fff" stroke-width="2.4"><circle cx="9" cy="15" r="4"/><circle cx="15" cy="9" r="4"/></g>',
        "circle"
      )
    case "winter_tire_restriction":
      // タイヤ＋雪の結晶
      return frame(
        '<circle cx="12" cy="12" r="6.5" fill="none" stroke="#fff" stroke-width="3"/><g stroke="#fff" stroke-width="1.6" stroke-linecap="round"><path d="M12 8.5 V15.5 M9 10 L15 14 M15 10 L9 14"/></g>',
        "square"
      )
    case "speed_restriction":
      // 速度標識風の赤丸（数字は出さず針で示す）
      return (
        '<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))">' +
        '<circle cx="12" cy="12" r="10" fill="#fff" stroke="#dc2626" stroke-width="3.5"/>' +
        '<path d="M12 12 L16 8" stroke="#111827" stroke-width="2.2" stroke-linecap="round"/>' +
        '<circle cx="12" cy="12" r="1.8" fill="#111827"/></svg>'
      )
    default:
      return frame(
        '<rect x="11" y="9" width="2" height="6" rx="1" fill="#fff"/><circle cx="12" cy="17.6" r="1.3" fill="#fff"/>',
        "triangle"
      )
  }
}

function RestrictionIcon({ kind }: { kind: RestrictionKind }) {
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 align-middle [&>svg]:size-5"
      dangerouslySetInnerHTML={{ __html: restrictionSvg(kind) }}
    />
  )
}


// 店舗一覧（Web版 components/sapa-shops.tsx と同じ見た目・絞り込み）。
// あちらを import すると lib/sapa.ts 経由で sapa.json 全体（1.6MB）が
// trafficページのバンドルに入るため、ここに複製する。
const SHOP_FOOD_CATEGORIES = new Set([
  "軽食・カフェ・レストラン", "フードコート", "レストラン",
  "スナック・フードコート", "テイクアウト", "カフェ", "飲食店", "食堂",
  "専門店グルメ", "ベーカリー", "お弁当＆デリ", "イートイン",
])
const SHOP_SHOP_CATEGORIES = new Set([
  "お土産・産直販売", "おみやげ", "ショッピング", "専門店ショッピング",
  "売店", "食品", "衣服・服飾雑貨", "コンビニ", "コンビニエンスストア",
  "生活・暮らし・日用雑貨",
])
type ShopGroup = "食事" | "お土産・売店" | "24時間" | "その他施設"
function shopGroupsOf(category: string | null, hours: string | null): ShopGroup[] {
  const groups: ShopGroup[] = []
  const cat = category ?? ""
  if (SHOP_FOOD_CATEGORIES.has(cat) || cat.includes("食堂") || cat.includes("カフェ"))
    groups.push("食事")
  else if (SHOP_SHOP_CATEGORIES.has(cat)) groups.push("お土産・売店")
  else groups.push("その他施設")
  if (hours && hours.includes("24時間")) groups.push("24時間")
  return groups
}
function SapaShopsInline({
  shops,
}: {
  shops: [string | null, string | null, string | null][]
}) {
  const [filter, setFilter] = useState<"全部" | ShopGroup>("全部")
  const filters: ("全部" | ShopGroup)[] = [
    "全部", "食事", "お土産・売店", "24時間", "その他施設",
  ]
  const available = filters.filter(
    (f) => f === "全部" || shops.some(([, c, h]) => shopGroupsOf(c, h).includes(f))
  )
  const list =
    filter === "全部"
      ? shops
      : shops.filter(([, c, h]) => shopGroupsOf(c, h).includes(filter))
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
              filter === f ? "shrink-0 rounded-full" : "shrink-0 rounded-full bg-card"
            }
            onClick={() => setFilter(f)}
          >
            {f}
          </Button>
        ))}
      </div>
      <div className="rounded-md border border-border bg-card px-4">
        {list.map(([name, category, hours], i) => (
          <div
            key={`${name}-${i}`}
            className="flex items-baseline justify-between gap-3 border-b border-border py-2.5 last:border-b-0"
          >
            <div className="min-w-0">
              <span className="break-words text-sm font-bold text-foreground [overflow-wrap:anywhere]">
                {name}
              </span>
              {category && (
                <span className="block text-[11px] text-muted-foreground">
                  {category}
                </span>
              )}
            </div>
            {hours && (
              <span className="min-w-0 max-w-[58%] break-words text-right text-sm font-semibold tabular-nums text-foreground [overflow-wrap:anywhere]">
                {hours}
                {hours.includes("24時間") && (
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

// SA・PA詳細シート（appモード専用）。Webの詳細ページと同じ公式情報の事実のみ。
// 記載がない項目は出さない。
function SapaDetailSheet({
  detail,
  state,
  onClose,
}: {
  detail: SapaDetailFull | null
  state: "idle" | "loading" | "error"
  onClose: () => void
}) {
  // シート表示中は背後のページをスクロールさせない（iOS WebViewで
  // シートをスワイプすると背後が動く不具合の対策）。閉じたら位置を戻す。
  useEffect(() => {
    const scrollY = window.scrollY
    const body = document.body
    const prev = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      overflow: body.style.overflow,
    }
    body.style.position = "fixed"
    body.style.top = `-${scrollY}px`
    body.style.left = "0"
    body.style.right = "0"
    body.style.overflow = "hidden"
    return () => {
      body.style.position = prev.position
      body.style.top = prev.top
      body.style.left = prev.left
      body.style.right = prev.right
      body.style.overflow = prev.overflow
      window.scrollTo(0, scrollY)
    }
  }, [])
  const badges = detail
    ? SAPA_DETAIL_FACILITIES.flatMap((b) => {
        const v = detail.facilities[b.key]
        if (v === true) return [{ label: b.label, on: true }]
        if (v === false && b.key6) return [{ label: `${b.label}なし`, on: false }]
        return []
      })
    : []
  const parkingTotal =
    detail && (detail.parking.large != null || detail.parking.small != null)
      ? (detail.parking.large ?? 0) + (detail.parking.small ?? 0)
      : null
  const h24 = detail
    ? [
        typeof detail.facilities.gas_station_hours === "string" &&
        detail.facilities.gas_station_hours.includes("24時間")
          ? "給油"
          : null,
        detail.facilities.food24h ? "食事" : null,
        detail.facilities.shop24h ? "売店" : null,
      ].filter(Boolean)
    : []
  const icText = detail
    ? [detail.prev_ic, detail.next_ic]
        .filter((x) => x.name)
        .map((x) => `${x.name}${x.km != null ? `（${x.km}km）` : ""}`)
        .join(" ／ ")
    : ""
  // Web版詳細ページ（app/sapa/[slug]）と同じ項目・順序
  const rows: [string, string][] = []
  if (detail) {
    rows.push([
      "所在地",
      detail.address ||
        (detail.prefecture
          ? `${detail.prefecture}（詳細住所の公式掲載なし）`
          : "公式掲載なし"),
    ])
    rows.push([
      "駐車台数",
      parkingTotal != null
        ? `大型${detail.parking.large ?? "—"}台／小型${detail.parking.small ?? "—"}台`
        : "公式掲載なし",
    ])
    if (detail.facilities.fuel && detail.facilities.gas_station_hours)
      rows.push(["給油", String(detail.facilities.gas_station_hours)])
    if (detail.fees.shower != null)
      rows.push(["シャワー料金", String(detail.fees.shower)])
    if (detail.fees.lodging != null)
      rows.push(["宿泊料金", String(detail.fees.lodging)])
    if (icText) rows.push(["前後のIC", icText])
    rows.push(["運営", detail.operator])
    rows.push(["確認日", `${detail.checked_date}（公式情報）`])
  }
  const neighborPrev = detail?.neighbors[0] ?? null
  const neighborNext = detail?.neighbors[1] ?? null
  const aroundSapa = detail
    ? [
        ...(detail.prev_sapa ?? []).map(
          (x) => `${sapaShortName(x.name)}${x.km != null ? `（${x.km}km）` : ""}`
        ),
        ...(detail.next_sapa ?? []).map(
          (x) => `${sapaShortName(x.name)}${x.km != null ? `（${x.km}km）` : ""}`
        ),
      ]
    : []

  return (
    <div
      className="fixed inset-0 z-[2000] overscroll-contain"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label="詳細を閉じる"
        className="absolute inset-0 touch-none bg-foreground/40"
        onClick={onClose}
      />
      <div className="absolute inset-x-0 bottom-0 max-h-[85svh] touch-pan-y overflow-y-auto overscroll-contain rounded-t-2xl bg-background shadow-xl [-webkit-overflow-scrolling:touch]">
        {/* 下部はネイティブ側のフローティングボタンと重ならないよう余白を取る */}
        <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-28 pt-4">
          {/* Web版詳細ページと同じ青い見出しカード */}
          <div className="relative rounded-xl bg-primary px-4 py-5 text-primary-foreground">
            <button
              type="button"
              aria-label="閉じる"
              className="absolute right-3 top-3 shrink-0 rounded-full bg-primary-foreground/20 p-2 text-primary-foreground"
              onClick={onClose}
            >
              <X className="size-5" />
            </button>
            {detail && (
              <p className="text-[13px] opacity-85">
                {detail.route}
                {detail.direction && !detail.route.includes(detail.direction)
                  ? `（${detail.direction}）`
                  : ""}
              </p>
            )}
            <h2 className="mt-1 pr-10 text-[28px] font-extrabold leading-tight">
              {detail ? sapaShortName(detail.name) : "SA・PA詳細"}
            </h2>
            {detail && (neighborPrev || neighborNext) && (
              <>
                <div className="relative mx-1 mb-1 mt-4 h-1 rounded bg-primary-foreground/35" aria-hidden>
                  {neighborPrev && (
                    <span className="absolute left-[4%] top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground" />
                  )}
                  <span
                    className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-yellow-400"
                    style={{
                      left:
                        neighborPrev && neighborNext
                          ? "50%"
                          : neighborPrev
                            ? "96%"
                            : "4%",
                    }}
                  />
                  {neighborNext && (
                    <span className="absolute left-[96%] top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground" />
                  )}
                </div>
                <div className="relative mx-1 h-4 text-[11px] opacity-90">
                  {neighborPrev && (
                    <span className="absolute left-[4%] max-w-[38%] -translate-x-1/2 truncate">
                      {sapaShortName(neighborPrev)}
                    </span>
                  )}
                  <span
                    className="absolute max-w-[38%] -translate-x-1/2 truncate font-bold"
                    style={{
                      left:
                        neighborPrev && neighborNext
                          ? "50%"
                          : neighborPrev
                            ? "96%"
                            : "4%",
                    }}
                  >
                    {sapaShortName(detail.name)}
                  </span>
                  {neighborNext && (
                    <span className="absolute left-[96%] max-w-[38%] -translate-x-1/2 truncate">
                      {sapaShortName(neighborNext)}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {state === "loading" && (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-3/5" />
            </div>
          )}
          {state === "error" && (
            <p className="rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
              詳細を取得できませんでした。通信状態を確認して、もう一度お試しください。
            </p>
          )}

          {detail && state === "idle" && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-border bg-card px-2 py-3 text-center">
                  <span className="block text-[22px] font-extrabold tabular-nums text-foreground">
                    {parkingTotal != null ? `${parkingTotal}台` : "—"}
                  </span>
                  <span className="block text-[11px] leading-tight text-muted-foreground">
                    駐車
                    {detail.parking.large != null || detail.parking.small != null
                      ? `（大型${detail.parking.large ?? "—"}・小型${detail.parking.small ?? "—"}）`
                      : ""}
                  </span>
                </div>
                <div className="rounded-xl border border-border bg-card px-2 py-3 text-center">
                  <span className="block text-[22px] font-extrabold tabular-nums text-foreground">
                    {detail.shops.length}件
                  </span>
                  <span className="block text-[11px] leading-tight text-muted-foreground">
                    店舗・施設
                  </span>
                </div>
                <div className="rounded-xl border border-border bg-card px-2 py-3 text-center">
                  <span className="block text-[22px] font-extrabold text-foreground">
                    {h24.length > 0 ? "24時間" : "—"}
                  </span>
                  <span className="block text-[11px] leading-tight text-muted-foreground">
                    {h24.length > 0 ? h24.join("・") : "24時間営業なし"}
                  </span>
                </div>
              </div>

              {badges.length > 0 && (
                <div className="flex flex-wrap gap-1.5" aria-label="設備">
                  {badges.map((b) => (
                    <span
                      key={b.label}
                      className={
                        b.on
                          ? "rounded-full border-[1.5px] border-primary bg-card px-3 py-1 text-[13px] font-bold text-primary"
                          : "rounded-full border border-border bg-card px-3 py-1 text-[13px] text-muted-foreground line-through"
                      }
                    >
                      {b.label}
                    </span>
                  ))}
                </div>
              )}

              {rows.length > 0 && (
                <section aria-label="基本情報" className="flex flex-col gap-3">
                  <SectionTitle>基本情報</SectionTitle>
                  <div className="rounded-md border border-border bg-card px-4">
                    <table className="w-full border-collapse text-sm">
                      <tbody>
                        {rows.map(([label, value], i) => (
                          <tr
                            key={label}
                            className={
                              i < rows.length - 1
                                ? "border-b border-border"
                                : ""
                            }
                          >
                            <th
                              scope="row"
                              className="w-28 py-2.5 pr-3 text-left align-top font-bold text-foreground"
                            >
                              {label}
                            </th>
                            <td className="py-2.5 text-foreground">{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    設備は公式情報に基づきます。公式に項目がない設備は表示していません。営業時間は変更される場合があります。
                  </p>
                </section>
              )}

              <section aria-label="店舗と営業時間" className="flex flex-col gap-3">
                <SectionTitle>店舗と営業時間</SectionTitle>
                {detail.shops.length > 0 ? (
                  <SapaShopsInline shops={detail.shops} />
                ) : (
                  <p className="rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                    店舗・施設の情報は公式サイトに掲載されていません。
                  </p>
                )}
              </section>

              {(neighborPrev || neighborNext) && (
                <section aria-label="隣のSA・PA" className="flex flex-col gap-3">
                  <SectionTitle>隣のSA・PA（{detail.route}）</SectionTitle>
                  <div className="grid grid-cols-2 gap-2">
                    {neighborPrev ? (
                      <div className="rounded-xl border border-border bg-card px-3 py-2.5 text-sm">
                        <span className="block text-[11px] text-muted-foreground">
                          隣の{neighborPrev.endsWith("サービスエリア") ? "SA" : "PA"}
                          {detail.direction ? `（${detail.direction}）` : ""}
                        </span>
                        <span className="font-bold text-primary">
                          {sapaShortName(neighborPrev)}
                        </span>
                      </div>
                    ) : (
                      <div />
                    )}
                    {neighborNext && (
                      <div className="rounded-xl border border-border bg-card px-3 py-2.5 text-right text-sm">
                        <span className="block text-[11px] text-muted-foreground">
                          隣の{neighborNext.endsWith("サービスエリア") ? "SA" : "PA"}
                          {detail.direction ? `（${detail.direction}）` : ""}
                        </span>
                        <span className="font-bold text-primary">
                          {sapaShortName(neighborNext)}
                        </span>
                      </div>
                    )}
                  </div>
                  {aroundSapa.length > 0 && (
                    <p className="text-sm text-foreground">
                      {aroundSapa.join(" ／ ")}
                    </p>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export function TrafficApp() {
  const [data, setData] = useState<TrafficData | null>(null)
  const [error, setError] = useState(false)
  const [tab, setTab] = useState("closures")
  const [legendOpen, setLegendOpen] = useState(false)
  // 地図モード: 初期は交通。パラメータ付き（X投稿の区間ズーム等）でも交通で開く
  const [mode, setMode] = useState<"traffic" | "sapa">("traffic")
  const [sapaFilter, setSapaFilter] = useState<number | null>(null)
  // アプリ埋め込みモードと、ネイティブ側の通知登録状態
  const [appMode, setAppMode] = useState(false)
  // 交通表示の地図高さ（svh）。境目のドラッグで変更できる。
  // 初期値はWeb 55、appモードは44（app判定時に切り替える）
  const [mapHeightSvh, setMapHeightSvh] = useState(55)
  const mapDragRef = useRef<{ startY: number; startSvh: number } | null>(null)
  const mapInvalidateAtRef = useRef(0)
  const [watches, setWatches] = useState<AppWatch[]>([])
  const watchesRef = useRef<AppWatch[]>([])
  // SA・PA詳細シート（appモードのみ）。データは初回タップ時に遅延取得する
  const [sapaDetail, setSapaDetail] = useState<SapaDetailFull | null>(null)
  const [sapaDetailState, setSapaDetailState] = useState<
    "idle" | "loading" | "error"
  >("idle")
  const sapaDetailCacheRef = useRef<Record<string, SapaDetailFull> | null>(null)
  // IC料金（appモードのみ）: タップしたICが到着、出発は現在地の最寄りIC
  const [fareTo, setFareTo] = useState<FareIc | null>(null)
  const [fareFrom, setFareFrom] = useState<FareIc | null>(null)
  const [fareFromCurrent, setFareFromCurrent] = useState(false)
  const [farePickerOpen, setFarePickerOpen] = useState(false)
  const [farePickerFor, setFarePickerFor] = useState<"from" | "to">("from")
  const [fareSearch, setFareSearch] = useState("")
  const [fareResult, setFareResult] = useState<FareViewData | null>(null)
  const [fareState, setFareState] = useState<"idle" | "loading" | "error">("idle")
  const [fareError, setFareError] = useState("")
  const [frequentIcs, setFrequentIcs] = useState<FareIc[]>([])
  const icNodesRef = useRef<FareIc[]>([])
  const icByCoordRef = useRef(new Map<string, FareIc[]>())
  const appModeRef = useRef(false)
  const fareFromManualRef = useRef(false)
  const openFareIcRef = useRef<(ic: FareIc) => void>(() => {})
  const modeRef = useRef<"traffic" | "sapa">("traffic")
  const sapaFilterRef = useRef<number | null>(null)
  const parkingRef = useRef<ParkingItem[]>([])

  const mapRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapInstance = useRef<any>(null)
  const mapDataRef = useRef<MapData | null>(null)
  const dataRef = useRef<TrafficData | null>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const networkLayerRef = useRef<any>(null)
  // 現在地（ブラウザ内だけで使い、サーバーへ送らない・保存しない）
  const currentPosRef = useRef<{ lat: number; lon: number } | null>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const currentPosLayerRef = useRef<any>(null)
  const userMovedRef = useRef(false)
  // URLパラメータによる初期フォーカス（X投稿リンク等から区間へズーム）
  // ?lat=35.1&lng=138.2&z=11&tab=closures|jams|restrictions
  // ?focus=加賀IC&tab=restrictions （IC名でも可。座標がない区間用）
  const focusRef = useRef<{
    lat?: number
    lng?: number
    zoom: number
    name?: string
  } | null>(null)
  // 隣接ICグラフ（通常路線3,102区間から構築）と区間折れ線キャッシュ
  const graphRef = useRef<{
    verts: [number, number][] // [lon, lat]
    // [隣接頂点, 距離km, 区間index, 区間形状を逆向きに使うか]
    adj: Map<number, [number, number, number, boolean][]>
    segs: [number, number][][] // 区間ごとの実形状 [lon, lat][]
    byName: Map<string, number[]>
  } | null>(null)
  const polylineCacheRef = useRef(new Map<string, [number, number][] | null>())
  // 楽天バナー表示計測用（外側ラッパーの監視と送信済みフラグ）
  const rakutenBannerRef = useRef<HTMLDivElement>(null)
  const rakutenBannerViewSentRef = useRef(false)

  // 楽天バナーの表示回数計測。バナーHTMLには触れず外側ラッパーを監視し、
  // 半分以上画面に入ったらGA4へ1回だけ送る（モード切替でも重複送信しない）。
  // GA未読み込み時は送らず監視を続け、次に画面へ入った時に再試行する。
  useEffect(() => {
    const el = rakutenBannerRef.current
    if (!el || rakutenBannerViewSentRef.current) return
    if (typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        if (typeof window.gtag !== "function") return
        rakutenBannerViewSentRef.current = true
        track("rakuten_banner_view", { traffic_mode: mode })
        observer.disconnect()
      },
      { threshold: 0.5 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [appMode, mode])

  const load = async () => {
    try {
      const r = await fetch(API_URL)
      if (!r.ok) throw new Error(String(r.status))
      const json = await r.json()
      dataRef.current = json
      setData(json)
      setError(false)
    } catch {
      setError(true)
    }
  }

  const loadParking = async () => {
    try {
      const r = await fetch(PARKING_API_URL)
      if (!r.ok) return
      const json = await r.json()
      if (json?.ok && Array.isArray(json.items)) {
        parkingRef.current = json.items
        refreshLabels()
      }
    } catch {
      // 満空が取れなくても地図は従来表示のまま
    }
  }

  useEffect(() => {
    // URLパラメータ（投稿リンクのズーム先・タブ）を先に読む
    const q = new URLSearchParams(window.location.search)
    if (q.get("app") === "1") {
      setAppMode(true)
      setMapHeightSvh(44)
      appModeRef.current = true
      loadIcNodes()
      document.documentElement.dataset.appMode = "1"
      window.__kosokuSetWatches = (list) => setWatches(list ?? [])
      window.webkit?.messageHandlers?.kosokuApp?.postMessage({
        type: "ready",
      })
    }
    const tabParam = q.get("tab")
    if (tabParam === "closures" || tabParam === "jams" || tabParam === "restrictions")
      setTab(tabParam)
    const lat = Number(q.get("lat"))
    const lng = Number(q.get("lng"))
    const zoom = Math.min(15, Math.max(6, Number(q.get("z")) || 11))
    if (q.get("lat") && q.get("lng") && Number.isFinite(lat) && Number.isFinite(lng)) {
      focusRef.current = { lat, lng, zoom }
    } else if (q.get("focus")) {
      focusRef.current = { name: q.get("focus") || "", zoom }
    }
    // 初回取得と5分ごとの再取得（外部APIとの同期）
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    loadParking()
    const t = setInterval(() => {
      load()
      loadParking()
    }, 5 * 60 * 1000)
    return () => clearInterval(t)
  }, [])

  // appモードは固定レイアウト（地図は固定高さ、一覧だけ内部スクロール）。
  // モード切替・ドラッグで地図の高さが変わったらLeafletへ再計算させる。
  // 1回のrAFではレイアウト確定前に走ってタイルが白く抜けることがあるため、
  // 二重rAF＋遅延でも再計算し、コンテナのサイズ変化自体も監視する。
  useEffect(() => {
    if (!appMode) return
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        mapInstance.current?.invalidateSize({ pan: false })
        refreshLabels()
      })
    })
    const timer = setTimeout(() => {
      mapInstance.current?.invalidateSize({ pan: false })
      refreshLabels()
    }, 350)
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appMode, mode])

  // 地図コンテナのサイズ変化（モード切替・ドラッグ・回転）を監視し、
  // Leafletのタイル再配置を間引いて行う。変化が止まった後にも必ず1回走らせる。
  useEffect(() => {
    if (!appMode || !mapRef.current) return
    let trailing: ReturnType<typeof setTimeout> | null = null
    let lastAt = 0
    const observer = new ResizeObserver(() => {
      const now = performance.now()
      if (now - lastAt >= 100) {
        lastAt = now
        mapInstance.current?.invalidateSize({ pan: false })
      }
      if (trailing) clearTimeout(trailing)
      trailing = setTimeout(() => {
        mapInstance.current?.invalidateSize({ pan: false })
        refreshLabels()
      }, 150)
    })
    observer.observe(mapRef.current)
    return () => {
      observer.disconnect()
      if (trailing) clearTimeout(trailing)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appMode])

  // SA・PAポップアップの「詳細を見る」（appモード）から詳細シートを開く。
  // LeafletポップアップはReact外のDOMなので、クリックを委譲で受ける。
  useEffect(() => {
    if (!appMode) return
    const onClick = async (e: MouseEvent) => {
      // 地図ポップアップの「解除後通知」ボタン（React外DOMのため委譲）
      const watchEl = (e.target as HTMLElement).closest<HTMLElement>(
        "[data-watch-road]"
      )
      if (watchEl) {
        const road = watchEl.dataset.watchRoad || ""
        const fromIc = watchEl.dataset.watchFrom || ""
        const toIc = watchEl.dataset.watchTo || ""
        window.webkit?.messageHandlers?.kosokuApp?.postMessage({
          type: "toggleWatch",
          road,
          fromIc,
          toIc,
        })
        // ネイティブからの確定状態が返るまで、表示だけ先に切り替える
        const key = `${road}|${fromIc}|${toIc}`
        const exists = watchesRef.current.some(
          (w) => `${w.road}|${w.fromIc}|${w.toIc}` === key
        )
        const next = exists
          ? watchesRef.current.filter(
              (w) => `${w.road}|${w.fromIc}|${w.toIc}` !== key
            )
          : [...watchesRef.current, { road, fromIc, toIc }]
        watchesRef.current = next
        setWatches(next)
        watchEl.textContent = exists ? "解除後通知" : "解除後通知 登録済み"
        return
      }
      const el = (e.target as HTMLElement).closest<HTMLElement>(
        "[data-sapa-detail]"
      )
      const slug = el?.dataset.sapaDetail
      if (!slug) return
      setSapaDetail(null)
      setSapaDetailState("loading")
      try {
        if (!sapaDetailCacheRef.current) {
          const r = await fetch("/sapa-detail.json?v=20261229-1")
          if (!r.ok) throw new Error(String(r.status))
          sapaDetailCacheRef.current = await r.json()
        }
        const detail = sapaDetailCacheRef.current?.[slug]
        if (!detail) throw new Error("not found")
        setSapaDetail(detail)
        setSapaDetailState("idle")
      } catch {
        setSapaDetailState("error")
      }
    }
    document.addEventListener("click", onClick)
    return () => document.removeEventListener("click", onClick)
  }, [appMode])

  // 現在地を取得して周辺にズームする。許可されない・取れない場合は何もしない
  // （全国表示のまま）。位置情報はブラウザ内だけで使い、送信・保存しない。
  function locateCurrentPosition(force: boolean) {
    if (!("geolocation" in navigator)) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude
        const lon = pos.coords.longitude
        currentPosRef.current = { lat, lon }
        const L = window.L
        const map = mapInstance.current
        if (!L || !map) return
        if (currentPosLayerRef.current) map.removeLayer(currentPosLayerRef.current)
        const group = L.layerGroup()
        if (pos.coords.accuracy > 0) {
          L.circle([lat, lon], {
            radius: pos.coords.accuracy,
            color: "#2563eb",
            weight: 1,
            opacity: 0.5,
            fillColor: "#2563eb",
            fillOpacity: 0.12,
          }).addTo(group)
        }
        L.marker([lat, lon], {
          icon: L.divIcon({
            className: "",
            html: '<div style="width:16px;height:16px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>',
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          }),
        })
          .bindPopup("<b>現在地</b>")
          .addTo(group)
        group.addTo(map)
        currentPosLayerRef.current = group
        // 初回はユーザーが既に地図を動かしていたら勝手に飛ばない。
        // ズーム11でIC・SA・PAラベルが見える。
        if (force || !userMovedRef.current) {
          map.setView([lat, lon], 11, { animate: false })
          refreshNetworkVisibility()
          refreshDynamicLayers()
          refreshLabels()
        }
      },
      () => {
        // 許可されなかった・取得できなかった場合は全国表示のまま
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    )
  }

  // ---- IC料金（appモードのみ） ----
  // 料金ノードを取得し、地図ノード座標→料金ノードの対応を作る。
  // 対応が付いたICだけタップできる（JCT等は対象外）。
  async function loadIcNodes() {
    try {
      const rows = (await fetch("/ic-nodes.json").then((r) => r.json())) as [
        string, string, string, string, number, number, string?,
      ][]
      const nodes: FareIc[] = rows
        .filter((r) => r[3] === "ic" || r[3] === "smart_ic" || r[3] === "sic")
        .map(([node_id, name, route_name, kind, lat, lon, reading]) => ({
          node_id, name, route_name, kind, lat, lon, reading: reading ?? "",
        }))
      icNodesRef.current = nodes
      const byCoord = new Map<string, FareIc[]>()
      for (const n of nodes) {
        const key = `${n.lon.toFixed(5)},${n.lat.toFixed(5)}`
        byCoord.set(key, [...(byCoord.get(key) ?? []), n])
      }
      icByCoordRef.current = byCoord
      setFrequentIcs(readFrequentIcs(nodes))
      refreshLabels()
    } catch {
      // 取れなければICタップが効かないだけ
    }
  }
  function fareIcAt(lon: number, lat: number, name: string): FareIc | null {
    const cands = icByCoordRef.current.get(`${lon.toFixed(5)},${lat.toFixed(5)}`)
    if (!cands?.length) return null
    // 同座標に複数路線のICがある場合（名古屋IC=東名/名二環など）は
    // 幹線側を優先する
    const score = (c: FareIc) =>
      (c.name === name ? 4 : 0) +
      (/高速道路/.test(c.route_name) ? 3 : /自動車道/.test(c.route_name) ? 2 : 0) +
      (/^\d+号/.test(c.route_name) ? 0 : 1)
    return [...cands].sort((a, b) => score(b) - score(a))[0]
  }
  function readFrequentIcs(nodes: FareIc[]): FareIc[] {
    try {
      const raw = localStorage.getItem("kosoku-frequent-ics")
      const list = raw ? (JSON.parse(raw) as { node_id: string; count: number }[]) : []
      return list
        .sort((a, b) => b.count - a.count)
        .flatMap((x) => nodes.filter((n) => n.node_id === x.node_id))
        .slice(0, 5)
    } catch {
      return []
    }
  }
  function bumpFrequentIcs(ics: FareIc[]) {
    try {
      const raw = localStorage.getItem("kosoku-frequent-ics")
      const list = raw ? (JSON.parse(raw) as { node_id: string; count: number }[]) : []
      for (const ic of ics) {
        const hit = list.find((x) => x.node_id === ic.node_id)
        if (hit) hit.count++
        else list.push({ node_id: ic.node_id, count: 1 })
      }
      localStorage.setItem("kosoku-frequent-ics", JSON.stringify(list.slice(0, 30)))
      setFrequentIcs(readFrequentIcs(icNodesRef.current))
    } catch {}
  }
  function nearestFareIc(lat: number, lon: number, excludeId?: string): FareIc | null {
    let best: FareIc | null = null
    let bestKm = Infinity
    for (const n of icNodesRef.current) {
      if (n.node_id === excludeId) continue
      const km = haversineKm(lat, lon, n.lat, n.lon)
      if (km < bestKm) { bestKm = km; best = n }
    }
    return best
  }
  function openFareIc(ic: FareIc) {
    setFareTo(ic)
    setFareResult(null)
    setFareState("idle")
    fareFromManualRef.current = false
    const pos = currentPosRef.current
    if (pos) {
      setFareFrom(nearestFareIc(pos.lat, pos.lon, ic.node_id))
      setFareFromCurrent(true)
    } else {
      setFareFrom(frequentIcs[0]?.node_id !== ic.node_id ? frequentIcs[0] ?? null : null)
      setFareFromCurrent(false)
      // 現在地がまだ無ければ取得を試み、取れたら出発に最寄りICを入れる
      if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (p) => {
            currentPosRef.current = { lat: p.coords.latitude, lon: p.coords.longitude }
            if (!fareFromManualRef.current) {
              setFareFrom(nearestFareIc(p.coords.latitude, p.coords.longitude, ic.node_id))
              setFareFromCurrent(true)
            }
          },
          () => {},
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
        )
      }
    }
  }
  openFareIcRef.current = openFareIc
  async function searchFare() {
    if (!fareFrom || !fareTo) return
    setFareState("loading")
    setFareResult(null)
    try {
      const q = new URLSearchParams({
        from: fareFrom.node_id,
        to: fareTo.node_id,
        class: "ordinary",
        departure: new Date().toISOString(),
      })
      const res = await fetch(`/api/fare?${q.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        throw new Error(
          res.status === 404
            ? "この区間の料金が見つかりませんでした。"
            : "計算できませんでした。"
        )
      }
      setFareResult({
        fromName: icDisplayName(fareFrom),
        fromSub: fareFrom.route_name,
        toName: icDisplayName(fareTo),
        toSub: fareTo.route_name,
        vehicleLabel: "普通車",
        distanceKm: data.distance_km,
        fares: data.fares,
        appliedEtc: data.applied?.etc ?? null,
        breakdown: data.breakdown ?? [],
        passed: data.passed ?? [],
      })
      setFareState("idle")
      bumpFrequentIcs([fareFrom, fareTo])
    } catch (e) {
      setFareError(e instanceof Error ? e.message : "計算できませんでした。")
      setFareState("error")
    }
  }
  // 料金結果シートを閉じた時、アプリ側へ知らせる（広告表示のきっかけ）。
  // 結果が表示されていた時だけ送る（計算中・エラーで閉じた時は送らない）。
  function closeFareResult() {
    if (fareResult) {
      window.webkit?.messageHandlers?.kosokuApp?.postMessage({
        type: "fareResultClosed",
      })
    }
    setFareResult(null)
    setFareState("idle")
  }
  // ICポップアップ・検索シート・結果シート表示中は背後をスクロールさせない
  useEffect(() => {
    if (!fareTo && !farePickerOpen && fareState === "idle" && !fareResult) return
    const scrollY = window.scrollY
    const body = document.body
    const prev = { position: body.style.position, top: body.style.top, overflow: body.style.overflow }
    body.style.position = "fixed"
    body.style.top = `-${scrollY}px`
    body.style.left = "0"
    body.style.right = "0"
    body.style.overflow = "hidden"
    return () => {
      body.style.position = prev.position
      body.style.top = prev.top
      body.style.overflow = prev.overflow
      window.scrollTo(0, scrollY)
    }
  }, [fareTo, farePickerOpen, fareState, fareResult])

  // 地図初期化（静的データ取得後）
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [md] = await Promise.all([
          // データ形式を変えたらvを上げる（旧JSONキャッシュで設備が空になる事故防止）
          fetch("/traffic-map-data.json?v=20261228-2").then((r) => r.json()),
          loadLeaflet(),
        ])
        if (cancelled || !mapRef.current || mapInstance.current) return
        mapDataRef.current = md
        const L = window.L
        const map = L.map(mapRef.current, { renderer: L.canvas() })
        map.fitBounds([
          [30.8, 129.0],
          [45.6, 146.2],
        ])
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "© OpenStreetMap contributors",
          maxZoom: 18,
          // 高さ変更直後に画面外タイルが無く白く抜けるのを抑える
          keepBuffer: 4,
        }).addTo(map)
        // 通常路線（IC座標間の直線）。拡大時は直線が道路を無視して市街地を
        // 横切って見えるため、ズーム9以上では消して背景タイルの道路表示に任せる。
        const lines = md.network.features[0].geometry.coordinates.map(
          (seg: [number, number][]) => seg.map(([lon, lat]) => [lat, lon])
        )
        networkLayerRef.current = L.polyline(lines, {
          color: "#2e9e4f",
          weight: 2,
          opacity: 0.9,
        }).addTo(map)
        mapInstance.current = map
        refreshNetworkVisibility()
        refreshDynamicLayers()
        refreshLabels()
        map.on("zoomend", () => {
          refreshNetworkVisibility()
          refreshDynamicLayers()
          refreshLabels()
        })
        map.on("moveend", () => {
          // 規制アイコンの集約は画面位置で決まるため移動でも描き直す
          refreshDynamicLayers()
          refreshLabels()
        })
        map.on("dragstart", () => {
          userMovedRef.current = true
        })
        // 投稿リンク等のフォーカス指定があれば、そのIC・区間へズームして開く
        // （通行止め・渋滞・規制・雪の全種類共通）。なければ現在地ズーム。
        const focus = focusRef.current
        let focused = false
        if (focus?.lat != null && focus?.lng != null) {
          map.setView([focus.lat, focus.lng], focus.zoom, { animate: false })
          focused = true
        } else if (focus?.name) {
          const base = normIc(focus.name).replace(
            /(IC|JCT|スマートIC|入口|出口)$/,
            ""
          )
          const node = (md.nodes as [number, number, string][]).find(
            (n) => n[2] === base || n[2] === normIc(focus.name)
          )
          if (node) {
            map.setView([node[1], node[0]], focus.zoom, { animate: false })
            focused = true
          }
        }
        if (focused) {
          userMovedRef.current = true
          refreshNetworkVisibility()
          refreshDynamicLayers()
          refreshLabels()
        } else {
          // 開いた時に現在地を取得して周辺にズーム（取れなければ全国表示のまま）
          locateCurrentPosition(false)
        }
      } catch {
        setError(true)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 通常路線の緑線は全国〜地方表示（ズーム8以下）だけ出す
  function refreshNetworkVisibility() {
    const map = mapInstance.current
    const layer = networkLayerRef.current
    if (!map || !layer) return
    const zoom = map.getZoom()
    if (zoom >= 9) {
      if (map.hasLayer(layer)) map.removeLayer(layer)
    } else {
      if (!map.hasLayer(layer)) layer.addTo(map)
      layer.setStyle(
        zoom >= 8
          ? { weight: 1.5, opacity: 0.55 }
          : { weight: 2, opacity: 0.9 }
      )
    }
  }

  // 区間線を端点同士の直線ではなく、隣接ICを経由する折れ線にする。
  // 通常路線の隣接区間グラフ上でA*探索し、中間IC列を辿る。
  // 辿れない区間（端点がグラフから遠い・孤立ノード等）はnullを返し直線で描く。
  function sectionPolyline(
    from: { lon: number; lat: number },
    to: { lon: number; lat: number },
    fromName?: string | null,
    toName?: string | null
  ): [number, number][] | null {
    const md = mapDataRef.current
    if (!md) return null
    if (!graphRef.current) {
      const verts: [number, number][] = []
      const index = new Map<string, number>()
      const adj = new Map<number, [number, number, number, boolean][]>()
      const vid = (lon: number, lat: number) => {
        const k = `${lon.toFixed(5)},${lat.toFixed(5)}`
        let i = index.get(k)
        if (i === undefined) {
          i = verts.length
          index.set(k, i)
          verts.push([lon, lat])
          adj.set(i, [])
        }
        return i
      }
      const distKm = (a: [number, number], b: [number, number]) =>
        Math.hypot((a[0] - b[0]) * 0.9, a[1] - b[1]) * 111
      const segs = md.network.features[0].geometry.coordinates
      segs.forEach((seg, si) => {
        const a = vid(seg[0][0], seg[0][1])
        const last = seg[seg.length - 1]
        const b = vid(last[0], last[1])
        let w = 0
        for (let i = 1; i < seg.length; i++) w += distKm(seg[i - 1], seg[i])
        adj.get(a)!.push([b, w, si, false])
        adj.get(b)!.push([a, w, si, true])
      })
      const byName = new Map<string, number[]>()
      for (const [lon, lat, name] of md.nodes) {
        const i = index.get(`${lon.toFixed(5)},${lat.toFixed(5)}`)
        if (i === undefined) continue
        const arr = byName.get(name) || []
        if (!arr.includes(i)) arr.push(i)
        byName.set(name, arr)
      }
      graphRef.current = { verts, adj, segs, byName }
    }
    const { verts, adj, segs, byName } = graphRef.current
    const distKm = (a: [number, number], b: [number, number]) =>
      Math.hypot((a[0] - b[0]) * 0.9, a[1] - b[1]) * 111
    // 端点をグラフ頂点へ寄せる。IC名が一致する頂点があれば優先（座標が
    // 数kmずれているJCT等）、なければ3km以内の最近傍頂点。
    const snap = (p: { lon: number; lat: number }, name?: string | null) => {
      const base = normIc(name).replace(/(IC|JCT|スマートIC|入口|出口)$/, "")
      const cand = base ? byName.get(base) : undefined
      if (cand && cand.length > 0) {
        let best = cand[0]
        let bestD = Infinity
        for (const i of cand) {
          const d = distKm(verts[i], [p.lon, p.lat])
          if (d < bestD) {
            bestD = d
            best = i
          }
        }
        if (bestD <= 10) return best
      }
      let best = -1
      let bestD = Infinity
      for (let i = 0; i < verts.length; i++) {
        const d = distKm(verts[i], [p.lon, p.lat])
        if (d < bestD) {
          bestD = d
          best = i
        }
      }
      return bestD <= 3 ? best : -1
    }
    const s = snap(from, fromName)
    const t = snap(to, toName)
    if (s < 0 || t < 0) return null
    const cacheKey = `${s}:${t}`
    const cached = polylineCacheRef.current.get(cacheKey)
    if (cached !== undefined) return cached
    let result: [number, number][] | null = null
    if (s === t) {
      result = [
        [from.lat, from.lon],
        [to.lat, to.lon],
      ]
    } else {
      // A*探索
      const gScore = new Map<number, number>([[s, 0]])
      const prev = new Map<number, [number, number, boolean]>()
      const open: [number, number][] = [[distKm(verts[s], verts[t]), s]]
      const closed = new Set<number>()
      while (open.length > 0) {
        let bi = 0
        for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i
        const [, u] = open.splice(bi, 1)[0]
        if (u === t) break
        if (closed.has(u)) continue
        closed.add(u)
        for (const [v, w, si, rev] of adj.get(u) || []) {
          const nd = (gScore.get(u) ?? Infinity) + w
          if (nd < (gScore.get(v) ?? Infinity)) {
            gScore.set(v, nd)
            prev.set(v, [u, si, rev])
            open.push([nd + distKm(verts[v], verts[t]), v])
          }
        }
      }
      if (prev.has(t)) {
        const edges: [number, boolean][] = []
        let u = t
        while (u !== s) {
          const [p, si, rev] = prev.get(u)!
          edges.push([si, rev])
          u = p
        }
        edges.reverse()
        const pts: [number, number][] = []
        for (const [si, rev] of edges) {
          const seg = rev ? [...segs[si]].reverse() : segs[si]
          for (const [lon, lat] of seg) {
            const pt: [number, number] = [lat, lon]
            const lastPt = pts[pts.length - 1]
            if (!lastPt || lastPt[0] !== pt[0] || lastPt[1] !== pt[1]) pts.push(pt)
          }
        }
        result = [[from.lat, from.lon], ...pts, [to.lat, to.lon]]
      }
    }
    polylineCacheRef.current.set(cacheKey, result)
    return result
  }

  // 折れ線の長さ方向の中点（アイコンを道路上に置くため）
  function polylineMid(line: [number, number][]): [number, number] {
    let total = 0
    const segLens: number[] = []
    for (let i = 1; i < line.length; i++) {
      const d = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
      segLens.push(d)
      total += d
    }
    let remain = total / 2
    for (let i = 0; i < segLens.length; i++) {
      if (remain <= segLens[i]) {
        const t = segLens[i] === 0 ? 0 : remain / segLens[i]
        return [
          line[i][0] + (line[i + 1][0] - line[i][0]) * t,
          line[i][1] + (line[i + 1][1] - line[i][1]) * t,
        ]
      }
      remain -= segLens[i]
    }
    return line[line.length - 1]
  }

  // 地図ポップアップ用の「解除後通知」ボタン（appモードのみ）。
  // クリックは委譲ハンドラで受けて toggleWatch ブリッジへ送る。
  function watchPopupButton(c: {
    road: string
    from_ic?: string | null
    to_ic?: string | null
  }): string {
    if (!isAppMode()) return ""
    const road = normRoad(c.road)
    const fromIc = normIc(c.from_ic)
    const toIc = normIc(c.to_ic)
    const watched = watchesRef.current.some(
      (w) =>
        `${normRoad(w.road)}|${normIc(w.fromIc)}|${normIc(w.toIc)}` ===
        `${road}|${fromIc}|${toIc}`
    )
    return (
      `<br><button type="button" data-watch-road="${escapeHtml(road)}" ` +
      `data-watch-from="${escapeHtml(fromIc)}" data-watch-to="${escapeHtml(toIc)}" ` +
      `style="margin-top:6px;padding:6px 14px;border:0;border-radius:8px;` +
      `background:var(--primary);color:var(--primary-foreground);font-weight:700;font-size:13px">` +
      `${watched ? "解除後通知 登録済み" : "解除後通知"}</button>`
    )
  }

  // 通行止め・渋滞・規制レイヤーを最新データで描き直す
  function refreshDynamicLayers() {
    const L = window.L
    const map = mapInstance.current
    const data = dataRef.current
    if (!L || !map || !data) return
    // SA・PAモードでは交通レイヤーを隠してSA・PAを見やすくする
    if (modeRef.current === "sapa") {
      if (map._trafficLayer) map.removeLayer(map._trafficLayer)
      map._trafficLayer = null
      return
    }
    // 区間線は拡大時も消さない。拡大時は白い縁取りを下に敷いて
    // 背景地図の道路と重なっても見分けられるようにし、両端に
    // 端点マーカーを置いて「どこからどこまでか」が分かるようにする。
    const zoomLevel = map.getZoom()
    const detailed = zoomLevel >= 11
    // 拡大するほど線を細くして、背景の道路を覆わないようにする
    const lineWeight = (base: number) =>
      zoomLevel >= 13
        ? Math.max(2.5, base - 2.5)
        : zoomLevel === 12
          ? Math.max(3, base - 2)
          : zoomLevel === 11
            ? Math.max(3.5, base - 1.5)
            : base
    const addSectionLine = (
      line: [number, number][],
      style: { color: string; weight: number; opacity: number; dashArray?: string },
      popup: string
    ) => {
      if (detailed) {
        L.polyline(line, {
          color: "#ffffff",
          weight: style.weight + (zoomLevel >= 13 ? 2.5 : 3),
          opacity: 0.9,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(group)
      }
      L.polyline(line, { ...style, lineCap: "round", lineJoin: "round" })
        .bindPopup(popup)
        .addTo(group)
      if (detailed && line.length >= 2) {
        for (const end of [line[0], line[line.length - 1]]) {
          L.circleMarker(end, {
            radius: zoomLevel >= 13 ? 4 : 5,
            color: "#ffffff",
            weight: 2,
            fillColor: style.color,
            fillOpacity: 1,
          })
            .bindPopup(popup)
            .addTo(group)
        }
      }
    }
    if (map._trafficLayer) map.removeLayer(map._trafficLayer)
    const group = L.layerGroup()
    for (const j of data.jams) {
      if (j.from_point && j.to_point) {
        const jamLine =
          sectionPolyline(j.from_point, j.to_point, j.from_ic, j.to_ic) || [
            [j.from_point.lat, j.from_point.lon],
            [j.to_point.lat, j.to_point.lon],
          ]
        const jamPopup = `<b>${normRoad(j.road)} 渋滞</b><br>${normIc(j.head_point_name || j.to_ic)}付近 ${j.distance_km ?? ""}km${watchPopupButton(j)}`
        addSectionLine(
          jamLine,
          { color: "#f97316", weight: lineWeight(6), opacity: 0.95 },
          jamPopup
        )
        L.marker(polylineMid(jamLine), {
          icon: L.divIcon({
            className: "",
            html: '<div style="width:40px;height:40px;display:flex;align-items:center;justify-content:center"><div style="width:22px;height:22px;border-radius:50%;background:#f97316;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4);color:#fff;font-size:14px;font-weight:700;line-height:18px;text-align:center">!</div></div>',
            iconSize: [40, 40],
            iconAnchor: [20, 20],
          }),
          zIndexOffset: 500,
        })
          .bindPopup(jamPopup)
          .addTo(group)
      } else if (j.to_point || j.from_point) {
        const p = (j.to_point || j.from_point) as Point & object
        L.circleMarker([p.lat, p.lon], {
          radius: 7,
          color: "#fff",
          weight: 2,
          fillColor: "#f97316",
          fillOpacity: 1,
        })
          .bindPopup(
            `<b>${normRoad(j.road)} 渋滞</b><br>${normIc(j.head_point_name || j.to_ic)}付近 ${j.distance_km ?? ""}km${watchPopupButton(j)}`
          )
          .addTo(group)
      }
    }
    // 規制: 区間線（破線）＋種類別アイコン。アイコンは画面上で近いものを
    // 集約して出す（全国表示でも埋もれないように）。
    const zoom = map.getZoom()
    const cell = zoom < 7 ? 40 : zoom < 10 ? 32 : 26
    const clusters = new Map<
      string,
      { x: number; y: number; items: Restriction[] }
    >()
    for (const c of data.restrictions) {
      const pts = [c.from_point, c.to_point].filter(Boolean) as {
        lon: number
        lat: number
      }[]
      if (pts.length === 0) continue
      const kind = restrictionKind(c)
      const line: [number, number][] | null =
        pts.length === 2
          ? sectionPolyline(pts[0], pts[1], c.from_ic, c.to_ic) ||
            pts.map((p) => [p.lat, p.lon] as [number, number])
          : null
      if (line) {
        addSectionLine(
          line,
          {
            color: RESTRICTION_COLOR[kind],
            weight: lineWeight(kind === "lane_restriction" ? 5 : 4),
            opacity: 0.9,
            dashArray: "7 5",
          },
          `<b>${normRoad(c.road)} ${RESTRICTION_LABEL[kind]}</b><br>${sectionText(c)}${c.direction ? `（${c.direction}）` : ""}<br>事象：${c.reason || ""}${watchPopupButton(c)}`
        )
      }
      const mid: [number, number] = line
        ? polylineMid(line)
        : [pts[0].lat, pts[0].lon]
      const pt = map.latLngToContainerPoint(mid)
      const key = `${Math.floor(pt.x / cell)}:${Math.floor(pt.y / cell)}`
      const cur = clusters.get(key)
      if (cur) cur.items.push(c)
      else clusters.set(key, { x: mid[0], y: mid[1], items: [c] })
    }
    for (const { x: lat, y: lon, items } of clusters.values()) {
      const kind = restrictionKind(items[0])
      const popup =
        items.length === 1
          ? `<b>${normRoad(items[0].road)} ${RESTRICTION_LABEL[kind]}</b><br>${sectionText(items[0])}${items[0].direction ? `（${items[0].direction}）` : ""}<br>事象：${items[0].reason || ""}${watchPopupButton(items[0])}`
          : `<b>規制 ${items.length}件</b><br>` +
            items
              .slice(0, 8)
              .map(
                (c) =>
                  `${normRoad(c.road)} ${sectionText(c)}（${RESTRICTION_LABEL[restrictionKind(c)]}）${watchPopupButton(c)}`
              )
              .join("<br>") +
            (items.length > 8 ? `<br>ほか${items.length - 8}件（一覧の規制タブへ）` : "")
      L.marker([lat, lon], {
        icon: L.divIcon({
          className: "",
          html: `<div style="width:40px;height:40px;display:flex;align-items:center;justify-content:center"><div style="width:24px;height:24px">${restrictionSvg(kind)}</div></div>`,
          iconSize: [40, 40],
          iconAnchor: [20, 20],
        }),
        zIndexOffset: 500,
      })
        .bindPopup(popup)
        .addTo(group)
    }
    for (const c of data.closures) {
      const pts = [c.from_point, c.to_point].filter(Boolean) as {
        lon: number
        lat: number
      }[]
      if (pts.length === 2) {
        // ランプ閉鎖（IC入口・出口）は from_ic がなく端点がランプ形状に沿わない
        // ため、線は描かずアイコンのみにする。本線通行止めだけ線を描く。
        const isRamp = !c.from_ic
        const line: [number, number][] =
          sectionPolyline(pts[0], pts[1], c.from_ic, c.to_ic) ||
          pts.map((p) => [p.lat, p.lon] as [number, number])
        if (!isRamp) {
          addSectionLine(
            line,
            { color: "#dc2626", weight: lineWeight(6), opacity: 0.95 },
            `<b>${normRoad(c.road)} 通行止め</b><br>${sectionText(c)}<br>事象：${c.reason || ""}${watchPopupButton(c)}`
          )
        }
        const mid: [number, number] = isRamp
          ? [(pts[0].lat + pts[1].lat) / 2, (pts[0].lon + pts[1].lon) / 2]
          : polylineMid(line)
        L.marker(mid, {
          icon: L.divIcon({
            className: "",
            html: '<div style="width:40px;height:40px;display:flex;align-items:center;justify-content:center"><div style="width:20px;height:20px;border-radius:50%;background:#dc2626;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4);position:relative"><div style="position:absolute;left:2px;right:2px;top:7px;height:4px;background:#fff;border-radius:2px"></div></div></div>',
            iconSize: [40, 40],
            iconAnchor: [20, 20],
          }),
        })
          .bindPopup(
            `<b>${normRoad(c.road)} 通行止め</b><br>${sectionText(c)}<br>事象：${c.reason || ""}${watchPopupButton(c)}`
          )
          .addTo(group)
      } else if (pts.length === 1) {
        L.circleMarker([pts[0].lat, pts[0].lon], {
          radius: 7,
          color: "#fff",
          weight: 2,
          fillColor: "#dc2626",
          fillOpacity: 1,
        })
          .bindPopup(`<b>${normRoad(c.road)} 通行止め</b><br>${sectionText(c)}${watchPopupButton(c)}`)
          .addTo(group)
      }
    }
    group.addTo(map)
    map._trafficLayer = group
  }

  useEffect(() => {
    refreshDynamicLayers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  // ポップアップ生成（React外）から参照するためrefにも保持する。
  // ここで描き直すと開いているポップアップが閉じるため、同期のみ。
  useEffect(() => {
    watchesRef.current = watches
  }, [watches])

  // IC・SA/PAマーカーとラベル（ズームで出し分け、表示範囲内のみ。
  // ラベルは画面上の矩形が重なるものを間引いて読める状態を保つ）
  // 交通モード: ICラベル優先（従来どおり）。SA・PAモード: SA・PAラベルを
  // 先に配置し、ICは小さい点＋薄いグレーの小ラベルで重なったら消す。
  function refreshLabels() {
    const L = window.L
    const map = mapInstance.current
    const md = mapDataRef.current
    if (!L || !map || !md) return
    if (map._labelLayer) map.removeLayer(map._labelLayer)
    const zoom = map.getZoom()
    const sapaMode = modeRef.current === "sapa"
    if (zoom < (sapaMode ? 8 : 9)) return
    const b = map.getBounds()
    const group = L.layerGroup()
    const placed: { x1: number; y1: number; x2: number; y2: number }[] = []
    const tryPlaceLabel = (lat: number, lon: number, name: string) => {
      const pt = map.latLngToContainerPoint([lat, lon])
      const w = name.length * 11 + 12
      const box = { x1: pt.x - w / 2, y1: pt.y - 30, x2: pt.x + w / 2, y2: pt.y - 12 }
      if (placed.some((q) => box.x1 < q.x2 && box.x2 > q.x1 && box.y1 < q.y2 && box.y2 > q.y1))
        return false
      placed.push(box)
      return true
    }
    const labelIcon = (name: string, color: string, opacity = 1) =>
      L.divIcon({
        className: "",
        html: `<div style="display:inline-block;background:#fff;border:1px solid ${color};color:${color};border-radius:4px;padding:0 4px;font-size:11px;font-weight:700;white-space:nowrap;opacity:${opacity};transform:translate(-50%,-160%)">${escapeHtml(name)}</div>`,
        iconSize: [0, 0],
      })
    const inBounds = (lon: number, lat: number) =>
      lon >= b.getWest() && lon <= b.getEast() && lat >= b.getSouth() && lat <= b.getNorth()
    // 満空データとの突合: 施設名（略記）一致＋座標が近いもの。方向は
    // 上下線で座標がほぼ同じため、最も近い1件を採用する
    const parkingFor = (lon: number, lat: number, name: string, type: string) => {
      // EXPASA海老名SA / NEOPASA静岡SA のような冠名は満空側にないため外す
      const base = sapaShortName(name).replace(/^(EXPASA|NEOPASA)/, "")
      // EXPASA海老名 のように種別が名前に含まれない施設がある
      const names = [base, `${base}${type}`]
      let best: ParkingItem | null = null
      let bestDist = 0.05
      for (const item of parkingRef.current) {
        if (!item.point || !item.name || !names.includes(item.name)) continue
        const d = Math.hypot(item.point.lon - lon, item.point.lat - lat)
        if (d < bestDist) {
          bestDist = d
          best = item
        }
      }
      return best
    }

    if (!sapaMode) {
      const drawNodes = () => {
        let count = 0
        for (const [lon, lat, name] of md.nodes) {
          if (count >= 250) break
          if (!inBounds(lon, lat)) continue
          count++
          const fareIc = appModeRef.current ? fareIcAt(lon, lat, name) : null
          if (fareIc) {
            // 当たり判定だけ広げる（見た目は変えない）。SA・PAは半径16＋
            // ラベルもタップ可なので、ICは半径22＋ラベルもタップ可にする
            L.circleMarker([lat, lon], { radius: 22, opacity: 0, fillOpacity: 0 })
              .on("click", () => openFareIcRef.current(fareIc))
              .addTo(group)
          }
          const dot = L.circleMarker([lat, lon], {
            radius: 4,
            color: "#fff",
            weight: 1.5,
            fillColor: "#2e9e4f",
            fillOpacity: 1,
          }).addTo(group)
          if (fareIc) dot.on("click", () => openFareIcRef.current(fareIc))
          if (zoom >= 10 && tryPlaceLabel(lat, lon, name)) {
            const label = L.marker([lat, lon], {
              interactive: !!fareIc,
              icon: labelIcon(name, "#166534"),
            }).addTo(group)
            if (fareIc) label.on("click", () => openFareIcRef.current(fareIc))
          }
        }
      }
      const drawSapa = () => {
        if (zoom >= 10) {
          let sapaCount = 0
          for (const [lon, lat, name, type, detail] of md.sapa) {
            if (sapaCount >= 120) break
            if (!inBounds(lon, lat)) continue
            sapaCount++
            const parking = parkingFor(lon, lat, name, type)
            const status = parking?.overall.label ?? null
            const ring = (status && PARKING_RING[status]) || null
            const color = type === "SA" ? SAPA_COLOR.SA : SAPA_COLOR.PA
            const popup = sapaPopup(name, detail, parking)
            L.circleMarker([lat, lon], { radius: 16, opacity: 0, fillOpacity: 0 })
              .bindPopup(popup, { autoPan: false })
              .addTo(group)
            L.circleMarker([lat, lon], {
              radius: ring ? 8 : 6,
              color: ring ?? "#fff",
              weight: ring ? 3.5 : 2,
              fillColor: color,
              fillOpacity: 1,
            })
              .bindPopup(popup, { autoPan: false })
              .addTo(group)
            const label = sapaShortName(name) + (ring ? ` ${status}` : "")
            if (zoom >= 11 && tryPlaceLabel(lat, lon, label)) {
              L.marker([lat, lon], { icon: labelIcon(label, color) })
                .bindPopup(popup, { autoPan: false })
                .addTo(group)
            }
          }
        }
      }
      // 拡大時はSA・PAラベルも出すため先に配置し、ICは空いた所に置く
      if (zoom >= 12) { drawSapa(); drawNodes() } else { drawNodes(); drawSapa() }
      group.addTo(map)
      map._labelLayer = group
      return
    }

    // SA・PAモード: フィルタ該当を先に、その後残りのSA・PA、最後にIC
    const filterBit = sapaFilterRef.current
    const matches = (detail: SapaDetail | null) =>
      filterBit == null || (detail != null && (detail[1] & (1 << filterBit)) !== 0)
    const visibleSapa = md.sapa.filter(([lon, lat]) => inBounds(lon, lat))
    const orderedSapa = [
      ...visibleSapa.filter((e) => matches(e[4])),
      ...visibleSapa.filter((e) => !matches(e[4])),
    ]
    let sapaCount = 0
    for (const [lon, lat, name, type, detail] of orderedSapa) {
      if (sapaCount >= 250) break
      sapaCount++
      const hit = matches(detail)
      const parking = parkingFor(lon, lat, name, type)
      const status = parking?.overall.label ?? null
      const ring = (status && PARKING_RING[status]) || null
      const color = type === "SA" ? SAPA_COLOR.SA : SAPA_COLOR.PA
      const popup = sapaPopup(name, detail, parking)
      L.circleMarker([lat, lon], { radius: 16, opacity: 0, fillOpacity: 0 })
        .bindPopup(popup, { autoPan: false })
        .addTo(group)
      L.circleMarker([lat, lon], {
        radius: ring ? 8 : 6,
        color: ring ?? "#fff",
        weight: ring ? 3.5 : 2,
        fillColor: color,
        fillOpacity: hit ? 1 : 0.15,
        opacity: hit ? 1 : 0.3,
      })
        .bindPopup(popup, { autoPan: false })
        .addTo(group)
      // 引いたズームでは点中心、寄せたらラベル。非該当は薄く出す
      const label = sapaShortName(name) + (ring ? ` ${status}` : "")
      if (zoom >= 9 && tryPlaceLabel(lat, lon, label)) {
        L.marker([lat, lon], {
          icon: labelIcon(label, color, hit ? 1 : 0.35),
        })
          .bindPopup(popup, { autoPan: false })
          .addTo(group)
      }
    }
    // ICは目印として小さく薄く。ラベルは寄せた時だけ、SA・PAと重なれば消える
    if (zoom >= 10) {
      let count = 0
      for (const [lon, lat, name] of md.nodes) {
        if (count >= 250) break
        if (!inBounds(lon, lat)) continue
        count++
        const fareIc = appModeRef.current ? fareIcAt(lon, lat, name) : null
        if (fareIc) {
          L.circleMarker([lat, lon], { radius: 22, opacity: 0, fillOpacity: 0 })
            .on("click", () => openFareIcRef.current(fareIc))
            .addTo(group)
        }
        const dot = L.circleMarker([lat, lon], {
          radius: 3,
          color: "#fff",
          weight: 1,
          fillColor: zoom >= 12 ? "#2e9e4f" : "#9ca3af",
          fillOpacity: 0.9,
        }).addTo(group)
        if (fareIc) dot.on("click", () => openFareIcRef.current(fareIc))
        if (zoom >= 11 && tryPlaceLabel(lat, lon, name)) {
          // 拡大時はICもはっきり表示（配置はSA・PA優先のまま）
          const label = L.marker([lat, lon], {
            interactive: !!fareIc,
            icon:
              zoom >= 12
                ? labelIcon(name, "#166534")
                : L.divIcon({
                    className: "",
                    html: `<div style="display:inline-block;color:#6b7280;font-size:10px;font-weight:600;white-space:nowrap;text-shadow:0 0 3px #fff,0 0 3px #fff;transform:translate(-50%,-170%)">${escapeHtml(name)}</div>`,
                    iconSize: [0, 0],
                  }),
          }).addTo(group)
          if (fareIc) label.on("click", () => openFareIcRef.current(fareIc))
        }
      }
    }
    group.addTo(map)
    map._labelLayer = group
  }

  // 通知登録（アプリ埋め込み時のみ）。登録・解除はネイティブ側が持ち、
  // 結果は __kosokuSetWatches で返ってくる。
  const watchKey = (c: Closure) =>
    `${normRoad(c.road)}|${normIc(c.from_ic)}|${normIc(c.to_ic)}`
  const isWatched = (c: Closure) =>
    watches.some(
      (w) => `${normRoad(w.road)}|${normIc(w.fromIc)}|${normIc(w.toIc)}` === watchKey(c)
    )
  const toggleWatch = (c: Closure) => {
    window.webkit?.messageHandlers?.kosokuApp?.postMessage({
      type: "toggleWatch",
      road: normRoad(c.road),
      fromIc: normIc(c.from_ic),
      toIc: normIc(c.to_ic),
    })
  }
  const watchButton = (c: Closure) =>
    appMode ? (
      <button
        type="button"
        aria-label={isWatched(c) ? "通知登録を解除" : "この区間を通知登録"}
        onClick={() => toggleWatch(c)}
        className={`shrink-0 rounded-md p-2 ${
          isWatched(c) ? "text-primary" : "text-muted-foreground"
        }`}
      >
        {isWatched(c) ? (
          <BellRing className="size-5" />
        ) : (
          <Bell className="size-5" />
        )}
      </button>
    ) : null

  const switchMode = (next: "traffic" | "sapa") => {
    modeRef.current = next
    setMode(next)
    refreshDynamicLayers()
    refreshLabels()
  }
  const toggleSapaFilter = (bit: number) => {
    const next = sapaFilterRef.current === bit ? null : bit
    sapaFilterRef.current = next
    setSapaFilter(next)
    refreshLabels()
  }

  // 地図と一覧の境目ドラッグ（Webは両モード、appは交通表示のみ）。
  // ドラッグ中はReact再描画を避けて地図DOMの高さを直接変え、
  // Leafletの再計算は100ms間引き＋終了時に行う（タイル白抜け防止）。
  const clampMapSvh = (v: number) => Math.min(75, Math.max(25, v))
  const applyMapHeight = (svh: number) => {
    if (mapRef.current) {
      mapRef.current.style.height = `${svh}svh`
      mapRef.current.style.minHeight = "0px"
    }
  }
  const invalidateMapThrottled = () => {
    const now = performance.now()
    if (now - mapInvalidateAtRef.current < 100) return
    mapInvalidateAtRef.current = now
    mapInstance.current?.invalidateSize({ pan: false })
  }
  const onMapHandleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    mapDragRef.current = { startY: e.clientY, startSvh: mapHeightSvh }
  }
  const onMapHandleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = mapDragRef.current
    if (!drag) return
    const deltaSvh = ((e.clientY - drag.startY) / window.innerHeight) * 100
    applyMapHeight(clampMapSvh(drag.startSvh + deltaSvh))
    invalidateMapThrottled()
  }
  const onMapHandleUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = mapDragRef.current
    if (!drag) return
    mapDragRef.current = null
    const deltaSvh = ((e.clientY - drag.startY) / window.innerHeight) * 100
    setMapHeightSvh(clampMapSvh(drag.startSvh + deltaSvh))
    requestAnimationFrame(() => {
      mapInstance.current?.invalidateSize({ pan: false })
      refreshLabels()
    })
  }
  const resetMapHeight = () => {
    const initial = appMode ? 44 : 55
    setMapHeightSvh(initial)
    applyMapHeight(initial)
    requestAnimationFrame(() => {
      mapInstance.current?.invalidateSize({ pan: false })
      refreshLabels()
    })
  }

  const flyTo = (c: Closure | Jam) => {
    const map = mapInstance.current
    const p = c.from_point || c.to_point
    if (map && p) {
      map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), 10))
      // appモードは地図が上部固定で常に見えるため、ページを動かさない
      if (!appMode)
        mapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }

  const checkedAt = data?.checked_at
    ? data.checked_at.slice(0, 16).replace("T", " ")
    : null

  return (
    <div
      className={
        appMode ? "flex h-full min-h-0 flex-col gap-3" : "flex flex-col gap-4"
      }
    >
      {error && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>交通情報を取得できませんでした</AlertTitle>
          <AlertDescription>
            時間をおいて再読み込みするか、各道路事業者の公式サイトをご確認ください。
          </AlertDescription>
        </Alert>
      )}

      {/* appモード: 切替と地図は固定高さで上部に置き、一覧だけ内部スクロール */}
      <div
        data-traffic-mode={mode}
        className={
          appMode
            ? `flex flex-col gap-2 ${
                mode === "sapa" ? "min-h-0 flex-1" : "shrink-0"
              }`
            : "contents"
        }
      >
      <div className="flex shrink-0 flex-col gap-2">
        <ToggleGroup
          value={[mode]}
          onValueChange={(v: string[]) => {
            if (v[0] === "traffic" || v[0] === "sapa") switchMode(v[0])
          }}
          spacing={1}
          aria-label="地図モード"
          className="grid w-full grid-cols-2 rounded-lg bg-muted p-1"
        >
          <ToggleGroupItem
            value="traffic"
            className="w-full data-[pressed]:bg-primary data-[pressed]:font-bold data-[pressed]:text-primary-foreground data-[pressed]:hover:bg-primary/90 data-[pressed]:hover:text-primary-foreground"
          >
            交通
          </ToggleGroupItem>
          <ToggleGroupItem
            value="sapa"
            className="w-full data-[pressed]:bg-primary data-[pressed]:font-bold data-[pressed]:text-primary-foreground data-[pressed]:hover:bg-primary/90 data-[pressed]:hover:text-primary-foreground"
          >
            SA・PA
          </ToggleGroupItem>
        </ToggleGroup>
        {mode === "sapa" && (
          <ToggleGroup
            value={sapaFilter != null ? [String(sapaFilter)] : []}
            onValueChange={(v: string[]) =>
              toggleSapaFilter(v[0] != null ? Number(v[0]) : (sapaFilter ?? 0))
            }
            spacing={1}
            aria-label="設備で絞り込み"
            className="w-full justify-start overflow-x-auto pb-1"
          >
            {SAPA_FILTERS.map((label, bit) => (
              <ToggleGroupItem
                key={label}
                value={String(bit)}
                variant="outline"
                size="sm"
                className="shrink-0 rounded-full bg-card data-[pressed]:border-primary data-[pressed]:bg-primary data-[pressed]:font-bold data-[pressed]:text-primary-foreground data-[pressed]:hover:bg-primary/90 data-[pressed]:hover:text-primary-foreground"
              >
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        {mode === "sapa" && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>駐車場の枠</span>
            {Object.entries(PARKING_RING).map(([label, color]) => (
              <span key={label} className="inline-flex items-center gap-1">
                <span
                  className="inline-block size-2.5 rounded-full border-[3px]"
                  style={{ borderColor: color }}
                />
                {label}
              </span>
            ))}
            <span>枠なし＝空・データなし（対象116件）</span>
          </p>
        )}
      </div>

      <Card
        className={`overflow-hidden py-0 ${
          appMode && mode === "sapa" ? "min-h-0 flex-1" : ""
        }`}
      >
        <CardContent
          className={`relative p-0 ${
            appMode && mode === "sapa" ? "h-full" : ""
          }`}
        >
          <div className="absolute right-3 top-3 z-[1000] flex gap-2">
          <div className="relative">
            <Button
              variant="outline"
              size="sm"
              className="bg-card shadow"
              aria-expanded={legendOpen}
              onClick={() => setLegendOpen((v) => !v)}
            >
              <Info className="size-4" />
              凡例
            </Button>
            {legendOpen && (
              <div className="absolute right-0 top-full z-[1000] mt-2 w-56 rounded-lg border border-border bg-card p-3 shadow-lg">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-bold text-foreground">アイコンの説明</span>
                  <button
                    type="button"
                    aria-label="閉じる"
                    className="rounded p-1 text-muted-foreground hover:bg-muted"
                    onClick={() => setLegendOpen(false)}
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <ul className="flex flex-col gap-2 text-sm text-foreground">
                  <li className="flex items-center gap-2">
                    <span className="inline-block h-1 w-6 rounded bg-[#2e9e4f]" />
                    通常路線
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="inline-block h-1 w-6 rounded bg-red-600" />
                    通行止め
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="inline-block h-1 w-6 rounded bg-orange-500" />
                    渋滞
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="inline-block size-2.5 rounded-sm" style={{ backgroundColor: SAPA_COLOR.SA }} />
                    SA
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="inline-block size-2.5 rounded-sm" style={{ backgroundColor: SAPA_COLOR.PA }} />
                    PA
                  </li>
                  <li className="flex items-center gap-2">
                    <RestrictionIcon kind="lane_restriction" />
                    車線規制
                  </li>
                  <li className="flex items-center gap-2">
                    <RestrictionIcon kind="chain_restriction" />
                    チェーン規制
                  </li>
                  <li className="flex items-center gap-2">
                    <RestrictionIcon kind="winter_tire_restriction" />
                    冬用タイヤ規制
                  </li>
                  <li className="flex items-center gap-2">
                    <RestrictionIcon kind="speed_restriction" />
                    速度規制
                  </li>
                </ul>
              </div>
            )}
          </div>
            <Button
              variant="outline"
              size="sm"
              className="bg-card shadow"
              onClick={() => locateCurrentPosition(true)}
            >
              <LocateFixed className="size-4" />
              現在地
            </Button>
          </div>
          {/* classNameは固定する。Leafletがこの要素に leaflet-container 等の
              クラスを付けるため、Reactがclassを書き換えるとそれらが消え、
              タイルの max-width:none が外れて幅0（白抜け）になる。
              SA・PAモードの全面表示は親の data-traffic-mode で切り替える */}
          <div
            ref={mapRef}
            className="traffic-map h-[62vh] min-h-[420px] w-full"
            style={
              !(appMode && mode === "sapa")
                ? { height: `${mapHeightSvh}svh`, minHeight: 0 }
                : undefined
            }
          />
        </CardContent>
      </Card>
      </div>

      {!(appMode && mode === "sapa") && (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="地図の高さを変更"
          className={`flex shrink-0 cursor-row-resize touch-none select-none items-center justify-center ${
            appMode ? "-my-1 h-6" : "-my-2 h-4"
          }`}
          onPointerDown={onMapHandleDown}
          onPointerMove={onMapHandleMove}
          onPointerUp={onMapHandleUp}
          onPointerCancel={onMapHandleUp}
          onDoubleClick={resetMapHeight}
        >
          <span className="h-1.5 w-12 rounded-full bg-muted-foreground/40" />
        </div>
      )}

      {/* 楽天トラベル アフィリエイトバナー（交通・SA・PA両モードとも地図の下。
          Web表示のみでアプリ埋め込みでは出さない）。バナーHTML自体は改変せず、
          中央寄せとスマホ幅での収まりは外側ラッパーで制御する */}
      {!appMode && (
        <div ref={rakutenBannerRef} className="app-mode-hide -mt-2 flex flex-col items-center">
          <div className="w-full max-w-[644px]">
            <p className="text-[11px] leading-none text-muted-foreground">PR</p>
            <div
              className="px-[2px] text-center"
              dangerouslySetInnerHTML={{ __html: RAKUTEN_TRAVEL_BANNER_HTML }}
            />
          </div>
        </div>
      )}

      {mode === "traffic" && (
      <Card
        className={`overflow-hidden py-0 ${
          appMode ? "flex min-h-0 flex-1 flex-col gap-0" : ""
        }`}
      >
        <CardHeader className="flex shrink-0 flex-row flex-wrap items-center gap-3 border-b border-border px-4 py-3">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="closures">
                通行止め{data ? `（${data.closures.length}）` : ""}
              </TabsTrigger>
              <TabsTrigger value="jams">
                渋滞{data ? `（${data.jams.length}）` : ""}
              </TabsTrigger>
              <TabsTrigger value="restrictions">
                規制{data ? `（${data.restrictions.length}）` : ""}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent
          className={
            appMode
              ? "min-h-0 flex-1 overflow-y-auto overscroll-contain p-0 pb-24 [-webkit-overflow-scrolling:touch]"
              : "p-0"
          }
        >
          {!data ? (
            <div className="flex flex-col gap-2 p-4">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-3/5" />
            </div>
          ) : tab === "closures" ? (
            <ul className="divide-y divide-border">
              {data.closures.map((c, i) => (
                <li key={i} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => flyTo(c)}
                    className="flex min-w-0 flex-1 items-baseline gap-2.5 px-4 py-3 text-left transition-colors hover:bg-muted"
                  >
                    <Badge variant="destructive" className="shrink-0">
                      通行止め
                    </Badge>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold text-foreground">
                        {normRoad(c.road)} {sectionText(c)}
                        {c.direction ? `（${c.direction}）` : ""}
                      </span>
                      {c.reason && (
                        <span className="block text-sm text-muted-foreground">事象：{c.reason}</span>
                      )}
                    </span>
                  </button>
                  {watchButton(c)}
                </li>
              ))}
              {data.closures.length === 0 && (
                <li className="px-4 py-6 text-sm text-muted-foreground">
                  現在、通行止めはありません。
                </li>
              )}
            </ul>
          ) : tab === "jams" ? (
            <ul className="divide-y divide-border">
              {data.jams.map((j, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => flyTo(j)}
                    className="flex w-full items-baseline gap-2.5 px-4 py-3 text-left transition-colors hover:bg-muted"
                  >
                    <Badge className="shrink-0 bg-orange-500 text-white hover:bg-orange-500">
                      渋滞
                    </Badge>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold text-foreground">
                        {normRoad(j.road)} {normIc(j.head_point_name || j.to_ic)}付近
                        {j.direction ? `（${j.direction}）` : ""}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {j.distance_km != null ? `${j.distance_km}km` : ""}
                        {j.reason ? `　事象：${j.reason}` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {data.jams.length === 0 && (
                <li className="px-4 py-6 text-sm text-muted-foreground">現在、渋滞情報はありません。</li>
              )}
            </ul>
          ) : (
            <ul className="divide-y divide-border">
              {data.restrictions.map((c, i) => (
                <li key={i} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => flyTo(c)}
                    className="flex min-w-0 flex-1 items-baseline gap-2.5 px-4 py-3 text-left transition-colors hover:bg-muted"
                  >
                    <span className="flex shrink-0 items-center gap-1.5">
                      <RestrictionIcon kind={restrictionKind(c)} />
                      <Badge
                        className="text-white hover:opacity-100"
                        style={{
                          backgroundColor: RESTRICTION_COLOR[restrictionKind(c)],
                        }}
                      >
                        {RESTRICTION_LABEL[restrictionKind(c)]}
                      </Badge>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold text-foreground">
                        {normRoad(c.road)} {sectionText(c)}
                        {c.direction ? `（${c.direction}）` : ""}
                      </span>
                      {c.reason && (
                        <span className="block text-sm text-muted-foreground">事象：{c.reason}</span>
                      )}
                    </span>
                  </button>
                  {watchButton(c)}
                </li>
              ))}
              {data.restrictions.length === 0 && (
                <li className="px-4 py-6 text-sm text-muted-foreground">現在、規制情報はありません。</li>
              )}
            </ul>
          )}
        </CardContent>
      </Card>
      )}

      {appMode ? (
        <p className="shrink-0 text-xs text-muted-foreground">
          取得：{checkedAt || "—"}（5分ごとに更新）
        </p>
      ) : (
      <p className="text-xs leading-relaxed text-muted-foreground">
        緑の通常路線は全国〜地方表示のみで、拡大時は背景地図の道路表示に切り替わります。通行止め・渋滞・規制の区間線は隣接ICを経由する折れ線で、拡大時も白い縁取り付きで表示し、両端の丸印で区間の範囲を示します。規制アイコンは近いものを集約しています。
        通行止め・渋滞・規制の情報はNEXCO各社の公式交通情報（ドラとら／アイハイウェイ）をもとに5分ごとに更新しています（取得：
        {checkedAt || "—"}）。情報は目安です。実際の規制状況は各道路事業者の公式サイトでご確認ください。
        現在地はブラウザ内だけで使い、サーバーへ送信・保存しません。
        IC座標：RouteSearchノードデータ。SA・PA座標：OpenStreetMapとの名称照合（909件表示）。SA・PAの設備・駐車台数・給油営業時間は各事業者の公式情報（2026-12-26確認）で、上下線で設備が異なる場合があります。
        背景地図：© OpenStreetMap contributors。
      </p>
      )}

      {/* IC料金ポップアップ（appモードのみ） */}
      {appMode && fareTo && !farePickerOpen && fareState === "idle" && !fareResult && (
        <div
          className="fixed inset-0 z-[2000] overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label="料金を調べる"
        >
          <button
            type="button"
            aria-label="閉じる"
            className="absolute inset-0 touch-none bg-foreground/40"
            onClick={() => setFareTo(null)}
          />
          <div className="absolute left-1/2 top-1/2 w-[min(92vw,360px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card p-4 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold leading-tight text-foreground">
                {icDisplayName(fareTo)}
              </h2>
              <p className="text-[13px] text-muted-foreground">{fareTo.route_name}</p>
            </div>
            <button
              type="button"
              aria-label="閉じる"
              className="shrink-0 rounded-full bg-muted p-2 text-muted-foreground"
              onClick={() => setFareTo(null)}
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
            <div className="flex items-center gap-2">
              <span className="w-10 shrink-0 text-[13px] text-muted-foreground">出発</span>
              <span className="min-w-0 flex-1 truncate font-bold text-foreground">
                {fareFrom ? icDisplayName(fareFrom) : "未設定"}
              </span>
              {fareFromCurrent && (
                <span className="shrink-0 text-xs text-muted-foreground">現在地</span>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFarePickerFor("from")
                  setFareSearch("")
                  setFarePickerOpen(true)
                }}
              >
                変更
              </Button>
            </div>
            <div className="flex justify-center">
              <button
                type="button"
                aria-label="出発と到着を入れ替え"
                className="rounded-full border border-border bg-card p-1.5 text-primary"
                disabled={!fareFrom}
                onClick={() => {
                  if (!fareFrom) return
                  const from = fareFrom
                  setFareFrom(fareTo)
                  setFareTo(from)
                  setFareFromCurrent(false)
                  fareFromManualRef.current = true
                }}
              >
                <ArrowUpDown className="size-4" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-10 shrink-0 text-[13px] text-muted-foreground">到着</span>
              <span className="min-w-0 flex-1 truncate font-bold text-foreground">
                {icDisplayName(fareTo)}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFarePickerFor("to")
                  setFareSearch("")
                  setFarePickerOpen(true)
                }}
              >
                変更
              </Button>
            </div>
          </div>
          <Button
            type="button"
            className="mt-4 h-11 w-full font-bold"
            disabled={!fareFrom}
            onClick={searchFare}
          >
            料金を調べる
          </Button>
          </div>
        </div>
      )}

      {/* ICを選ぶシート（appモードのみ、出発・到着共通） */}
      {appMode && farePickerOpen && (
        <div className="fixed inset-0 z-[2000] overscroll-contain" role="dialog" aria-modal="true" aria-label={farePickerFor === "from" ? "出発ICを選ぶ" : "到着ICを選ぶ"}>
          <button
            type="button"
            aria-label="閉じる"
            className="absolute inset-0 touch-none bg-foreground/40"
            onClick={() => setFarePickerOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85svh] touch-pan-y overflow-y-auto overscroll-contain rounded-t-2xl bg-card shadow-xl [-webkit-overflow-scrolling:touch]">
            <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 pb-28 pt-4">
              <div className="mx-auto h-1 w-10 rounded-full bg-muted" />
              <h2 className="text-base font-extrabold text-foreground">
                {farePickerFor === "from" ? "出発ICを選ぶ" : "到着ICを選ぶ"}
              </h2>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={fareSearch}
                  onChange={(e) => setFareSearch(e.target.value)}
                  placeholder="IC名で検索"
                  className="h-11 pl-9"
                />
              </div>
              {(() => {
                const q = fareSearch.trim()
                const pick = (ic: FareIc) => {
                  if (farePickerFor === "from") {
                    setFareFrom(ic)
                    setFareFromCurrent(false)
                    fareFromManualRef.current = true
                  } else {
                    setFareTo(ic)
                  }
                  setFarePickerOpen(false)
                }
                const row = (ic: FareIc, sub: string, star = false) => (
                  <li key={`${star ? "f" : "n"}-${ic.node_id}`}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 border-b border-border py-2.5 text-left"
                      onClick={() => pick(ic)}
                    >
                      {star && <Star className="size-4 shrink-0 text-primary" fill="currentColor" />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold text-foreground">
                          {icDisplayName(ic)}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{sub}</span>
                      </span>
                      {(farePickerFor === "from" ? fareFrom : fareTo)?.node_id ===
                        ic.node_id && (
                        <span className="shrink-0 text-[13px] font-bold text-primary">選択中</span>
                      )}
                    </button>
                  </li>
                )
                if (q) {
                  const hits = icNodesRef.current
                    .filter((n) => n.name.includes(q) || n.reading.includes(q))
                    .slice(0, 30)
                  return hits.length > 0 ? (
                    <ul>{hits.map((ic) => row(ic, ic.route_name))}</ul>
                  ) : (
                    <p className="py-4 text-sm text-muted-foreground">見つかりませんでした。</p>
                  )
                }
                const pos = currentPosRef.current
                const base =
                  farePickerFor === "to"
                    ? fareFrom
                      ? { lat: fareFrom.lat, lon: fareFrom.lon }
                      : pos
                    : (pos ?? (fareTo ? { lat: fareTo.lat, lon: fareTo.lon } : null))
                const nearby = base
                  ? [...icNodesRef.current]
                      .sort(
                        (a, b) =>
                          haversineKm(base.lat, base.lon, a.lat, a.lon) -
                          haversineKm(base.lat, base.lon, b.lat, b.lon)
                      )
                      .slice(0, 10)
                  : []
                return (
                  <>
                    {frequentIcs.length > 0 && (
                      <>
                        <h3 className="text-[13px] font-bold text-muted-foreground">よく使うIC</h3>
                        <ul>{frequentIcs.map((ic) => row(ic, ic.route_name, true))}</ul>
                      </>
                    )}
                    <h3 className="text-[13px] font-bold text-muted-foreground">近い順</h3>
                    <ul>
                      {nearby.map((ic, i) =>
                        row(
                          ic,
                          i === 0 && farePickerFor === "from" && pos
                            ? "現在地から近い"
                            : ic.route_name
                        )
                      )}
                    </ul>
                  </>
                )
              })()}
            </div>
          </div>
        </div>
      )}

      {/* 料金結果シート（appモードのみ、Web版と同じ表示） */}
      {appMode && (fareState !== "idle" || fareResult) && (
        <div className="fixed inset-0 z-[2000] overscroll-contain" role="dialog" aria-modal="true" aria-label="料金結果">
          <button
            type="button"
            aria-label="閉じる"
            className="absolute inset-0 touch-none bg-foreground/40"
            onClick={closeFareResult}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85svh] touch-pan-y overflow-y-auto overscroll-contain rounded-t-2xl bg-muted shadow-xl [-webkit-overflow-scrolling:touch]">
            <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 pb-28 pt-4">
              <div className="mx-auto h-1 w-10 rounded-full bg-border" />
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-extrabold text-foreground">
                  {fareFrom && fareTo
                    ? `${icDisplayName(fareFrom)} → ${icDisplayName(fareTo)}`
                    : "料金結果"}
                </h2>
                <button
                  type="button"
                  aria-label="閉じる"
                  className="shrink-0 rounded-full bg-card p-2 text-muted-foreground shadow"
                  onClick={closeFareResult}
                >
                  <X className="size-5" />
                </button>
              </div>
              {fareState === "loading" && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> 計算中…
                </p>
              )}
              {fareState === "error" && (
                <p className="rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                  {fareError}
                </p>
              )}
              {fareResult && <FareResultView data={fareResult} />}
            </div>
          </div>
        </div>
      )}

      {appMode && (sapaDetail || sapaDetailState !== "idle") && (
        <SapaDetailSheet
          detail={sapaDetail}
          state={sapaDetailState}
          onClose={() => {
            setSapaDetail(null)
            setSapaDetailState("idle")
          }}
        />
      )}
    </div>
  )
}
