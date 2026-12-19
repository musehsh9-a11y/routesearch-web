import hubsData from "@/data/hubs.json"
import pairsData from "@/data/pairs.json"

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
  breakdown?: { route_name: string; km: number }[]
  passed?: string[]
  data_version?: string
} | null

export const hubs = hubsData as Hub[]
export const pairs = (pairsData as { pairs: Record<string, PairFare> }).pairs
export const hubBySlug = new Map(hubs.map((h) => [h.slug, h]))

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
  const minutes = Math.round((distanceKm / 84) * 60)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `約${h}時間${m ? `${m}分` : ""}` : `約${m}分`
}
export function gasolineYen(distanceKm: number | null | undefined) {
  if (distanceKm == null) return null
  return Math.round((distanceKm / 15) * 170)
}
