import hubsData from "@/data/hubs.json"
import { cities, cityPairs } from "@/lib/cities"
import pairsData from "@/data/pairs.json"
import pairsVehiclesData from "@/data/pairs-vehicles.json"

export type Hub = {
  slug: string
  name: string
  node_id: string
  route_name: string
  area: string
}
export type PairFare = {
  distance_km: number | null
  fares: {
    normal: number | null
    etc: number | null
    midnight: number | null
    holiday: number | null
  }
  breakdown?: { route_id?: string; route_name: string; km: number; fare_share?: number }[]
  passed?: { node_id: string; name: string }[]
  data_version?: string
} | null

export const hubs = hubsData as Hub[]
export const pairs = (pairsData as unknown as { pairs: Record<string, PairFare> }).pairs
// 旧形式（passed が文字列配列）のデータも読めるよう正規化する
for (const v of Object.values(pairs)) {
  if (v?.passed) {
    v.passed = (v.passed as unknown[]).map((x) =>
      typeof x === "string" ? { node_id: "", name: x } : (x as { node_id: string; name: string }),
    )
  }
}
export const pairsFetchedAt = (pairsData as { fetchedAt?: string }).fetchedAt ?? null
export const pairsFetchedDate = pairsFetchedAt
  ? new Date(pairsFetchedAt).toLocaleDateString("ja-JP", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "long",
      day: "numeric",
    })
  : null
export const hubBySlug = new Map(hubs.map((h) => [h.slug, h]))

/** 検索クエリで使われる都市名（IC名と異なるものだけ） */
const CITY_NAMES: Record<string, string> = {
  "sapporo-minami": "札幌",
  "aomori-chuo": "青森",
  "morioka-minami": "盛岡",
  "sendai-miyagi": "仙台",
  "yokohama-machida": "横浜",
  "chiba-higashi": "千葉",
  "niigata-chuo": "新潟",
  "kofu-showa": "甲府",
  "gifu-hashima": "岐阜",
  "kanazawa-nishi": "金沢",
  "kyoto-minami": "京都",
  "higashiosaka-minami": "大阪",
  "kobe-nishi": "神戸",
  "takamatsu-chuo": "高松",
  "kokura-higashi": "北九州",
  "asahikawa-takasu": "旭川",
  "akita-chuo": "秋田",
  "yamagata-zao": "山形",
}
export const cityName = (hub: Hub) => CITY_NAMES[hub.slug] ?? hub.name

export const pairKey = (from: string, to: string) => `${from}__${to}`
export const pairSlug = (from: string, to: string) => `${from}-to-${to}`

export function parsePairSlug(slug: string): { from: Hub; to: Hub } | null {
  const i = slug.indexOf("-to-")
  if (i < 0) return null
  const from = hubBySlug.get(slug.slice(0, i))
  const to = hubBySlug.get(slug.slice(i + 4))
  if (!from || !to || from.slug === to.slug) return null
  return { from, to }
}

export const yen = (v: number | null | undefined) =>
  v == null ? "—" : `${v.toLocaleString("ja-JP")}円`
export const kmText = (v: number | null | undefined) =>
  v == null ? "—" : `${v.toFixed(1)} km`
export function timeText(distanceKm: number | null | undefined) {
  if (distanceKm == null) return "—"
  const minutes = Math.round((distanceKm / 84) * 12) * 5
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `約${h}時間${m ? `${m}分` : ""}` : `約${m}分`
}
export function gasolineYen(distanceKm: number | null | undefined) {
  if (distanceKm == null) return null
  return Math.round((distanceKm / 15) * 170)
}

export type FareSet = {
  normal: number | null
  etc: number | null
  midnight: number | null
  holiday: number | null
}
export type VehicleFares = {
  light: FareSet
  medium: FareSet
  large: FareSet
  extra_large: FareSet
}
export const pairsVehicles = (
  pairsVehiclesData as { pairs: Record<string, VehicleFares> }
).pairs

/** ページとして公開してよい区間か（生成・sitemap・リンク生成で共通） */
export const isPublishable = (pair: PairFare) => !!pair && pair.fares.etc != null

/** 都市間ページ（/city/）がある組み合わせは、そちらが都市名クエリの正 */
export function cityPairSlugFor(from: Hub, to: Hub): string | null {
  const slugOf = (h: Hub) => cities.find((c) => c.hub === h.slug)?.slug
  const f = slugOf(from)
  const t = slugOf(to)
  if (!f || !t) return null
  return (
    cityPairs.find(
      (p) => (p.from === f && p.to === t) || (p.from === t && p.to === f),
    )?.slug ?? null
  )
}

/** 区間リンクの遷移先。都市間ページがある組はそちらへ */
export function routeHref(from: Hub, to: Hub): string {
  const cp = cityPairSlugFor(from, to)
  return cp ? `/city/${cp}/` : `/route/${pairSlug(from.slug, to.slug)}/`
}
