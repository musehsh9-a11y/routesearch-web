"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowDownUp,
  ChevronDown,
  ChevronLeft,
  History,
  Loader2,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { track } from "@/lib/analytics"
import { FareResultView } from "@/components/fare-result-view"

// ---------- types ----------
export type NodeItem = {
  node_id: string
  name: string
  route: string
  route_name: string
  company: string
  kind: string
  lat: number | null
  lon: number | null
}
type FareSet = {
  normal: number | null
  etc: number | null
  midnight: number | null
  holiday: number | null
}
type FareResponse = {
  from: { node_id: string; name: string; route: string; company: string }
  to: { node_id: string; name: string; route: string; company: string }
  class: string
  distance_km: number | null
  fares: FareSet
  conditions: {
    departure: string | null
    is_holiday: boolean
    is_midnight_window: boolean
  }
  applied: { etc: number | null; basis: string }
  breakdown: {
    route_id: string
    route_name: string
    company_id: string
    km: number | null
    fare_share: number
  }[]
  passed: { node_id: string; name: string }[]
  data_version: string
}
export type SelectedPlace = { node: NodeItem; placeName?: string }
type Place = SelectedPlace | null
type GeoPlace = { name: string; display: string; lat: number; lon: number }
type NearestCandidate = { node: NodeItem; distanceKm: number }
type HistoryItem = {
  from: NodeItem
  via: NodeItem | null
  to: NodeItem
  at: number
}

const VEHICLES = [
  { value: "light", label: "軽自動車" },
  { value: "ordinary", label: "普通車" },
  { value: "medium", label: "中型車" },
  { value: "large", label: "大型車" },
  { value: "extra_large", label: "特大車" },
] as const

const KIND_LABEL: Record<string, string> = {
  ic: "IC",
  jct: "JCT",
  smart_ic: "スマートIC",
  sic: "スマートIC",
  tollgate_mainline: "本線料金所",
  mainline_tollgate: "本線料金所",
  pa: "PA",
  connection: "接続",
}

const PRESETS: { label: string; from: NodeItem; to: NodeItem }[] = [
  {
    label: "東京 → 名古屋",
    from: { node_id: "TOMEI-01", name: "東京", route: "TOMEI", route_name: "東名高速道路", company: "NEXCO_CENTRAL", kind: "ic", lat: null, lon: null },
    to: { node_id: "TOMEI-30", name: "名古屋", route: "TOMEI", route_name: "東名高速道路", company: "NEXCO_CENTRAL", kind: "ic", lat: null, lon: null },
  },
  {
    label: "東京 → 京都南",
    from: { node_id: "TOMEI-01", name: "東京", route: "TOMEI", route_name: "東名高速道路", company: "NEXCO_CENTRAL", kind: "ic", lat: null, lon: null },
    to: { node_id: "TWN-KANSAI-04", name: "京都南", route: "MEISHIN", route_name: "名神高速道路", company: "NEXCO_WEST", kind: "ic", lat: null, lon: null },
  },
  {
    label: "東京 → 仙台宮城",
    from: { node_id: "TOMEI-01", name: "東京", route: "TOMEI", route_name: "東名高速道路", company: "NEXCO_CENTRAL", kind: "ic", lat: null, lon: null },
    to: { node_id: "TEN-TOHOKU01-21", name: "仙台宮城", route: "TOHOKU", route_name: "東北道", company: "NEXCO_EAST", kind: "ic", lat: null, lon: null },
  },
  {
    label: "名古屋 → 京都南",
    from: { node_id: "TOMEI-30", name: "名古屋", route: "TOMEI", route_name: "東名高速道路", company: "NEXCO_CENTRAL", kind: "ic", lat: null, lon: null },
    to: { node_id: "TWN-KANSAI-04", name: "京都南", route: "MEISHIN", route_name: "名神高速道路", company: "NEXCO_WEST", kind: "ic", lat: null, lon: null },
  },
]

const yen = (v: number | null | undefined) =>
  v == null ? "—" : `${v.toLocaleString("ja-JP")}円`
const kmText = (v: number | null | undefined) =>
  v == null ? "—" : `${v.toFixed(1)} km`

export function localInputValue(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
function departureIso(value: string) {
  // datetime-local はローカル時刻。JSTとして絶対時刻に変換する。
  return new Date(`${value}:00+09:00`).toISOString()
}

// ---------- 最寄りIC ----------
let icNodesPromise: Promise<NodeItem[]> | null = null
function loadIcNodes(): Promise<NodeItem[]> {
  if (!icNodesPromise) {
    icNodesPromise = fetch("/ic-nodes.json")
      .then((r) => r.json())
      .then((rows: [string, string, string, string, number, number, string?][]) =>
        rows.map(([node_id, name, route_name, kind, lat, lon]) => ({
          node_id,
          name,
          route: "",
          route_name,
          company: "",
          kind,
          lat,
          lon,
        })),
      )
      .catch(() => [])
  }
  return icNodesPromise
}
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
async function nearestIcs(place: GeoPlace): Promise<NearestCandidate[]> {
  const nodes = await loadIcNodes()
  return nodes
    .filter((n) => n.lat != null && n.lon != null)
    .map((node) => ({
      node,
      distanceKm: haversineKm(place.lat, place.lon, node.lat!, node.lon!),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 5)
}

// Nominatimは1秒1回まで。全ピッカー共通で間隔を空ける。
let lastGeocodeAt = 0

// ---------- IC picker ----------
function IcPicker({
  label,
  value,
  onChange,
  placeholder,
  onRemove,
}: {
  label: string
  value: Place
  onChange: (p: Place) => void
  placeholder: string
  onRemove?: () => void
}) {
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NodeItem[]>([])
  const [places, setPlaces] = useState<GeoPlace[]>([])
  const [placeError, setPlaceError] = useState<string | null>(null)
  const [loadingIc, setLoadingIc] = useState(false)
  const [loadingPlace, setLoadingPlace] = useState(false)
  const [loadingNearest, setLoadingNearest] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const placeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seq = useRef(0)
  const placeSeq = useRef(0)

  const search = useCallback((q: string) => {
    if (timer.current) clearTimeout(timer.current)
    if (placeTimer.current) clearTimeout(placeTimer.current)
    setPlaceError(null)
    if (!q.trim()) {
      setItems([])
      setPlaces([])
      setLoadingIc(false)
      setLoadingPlace(false)
      return
    }
    // IC名検索（高速）
    setLoadingIc(true)
    timer.current = setTimeout(async () => {
      const my = ++seq.current
      try {
        const res = await fetch(`/api/nodes?q=${encodeURIComponent(q.trim())}`)
        const data = (await res.json()) as { nodes?: NodeItem[] }
        if (my !== seq.current) return
        const seen = new Set<string>()
        const list = (data.nodes ?? []).filter((n) => {
          if (!["ic", "smart_ic", "sic", "tollgate_mainline", "mainline_tollgate"].includes(n.kind))
            return false
          const key = `${n.name}|${n.route_name}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        setItems(list.slice(0, 8))
      } catch {
        if (my === seq.current) setItems([])
      } finally {
        if (my === seq.current) setLoadingIc(false)
      }
    }, 200)
    // 地名検索（Nominatim、1秒1回までなので長めに待つ）
    if (q.trim().length >= 2) {
      setLoadingPlace(true)
      placeTimer.current = setTimeout(async () => {
        const my = ++placeSeq.current
        const wait = lastGeocodeAt + 1100 - Date.now()
        if (wait > 0) await new Promise((r) => setTimeout(r, wait))
        if (my !== placeSeq.current) return
        lastGeocodeAt = Date.now()
        try {
          const res = await fetch(`/api/geocode?q=${encodeURIComponent(q.trim())}`)
          const data = (await res.json()) as { places?: GeoPlace[] }
          if (my !== placeSeq.current) return
          setPlaces(data.places ?? [])
        } catch {
          if (my === placeSeq.current) setPlaces([])
        } finally {
          if (my === placeSeq.current) setLoadingPlace(false)
        }
      }, 1100)
    } else {
      setPlaces([])
      setLoadingPlace(false)
    }
  }, [])

  async function pickPlace(place: GeoPlace) {
    setLoadingNearest(true)
    setPlaceError(null)
    try {
      const candidates = await nearestIcs(place)
      const best = candidates[0]
      if (!best) {
        setPlaceError("近くにICが見つかりませんでした。")
        return
      }
      track("select_ic", { search_type: "place", field: label })
      onChange({ node: best.node, placeName: place.name })
      setOpen(false)
    } finally {
      setLoadingNearest(false)
    }
  }

  const loading = loadingIc || loadingPlace || loadingNearest
  const empty = !loading && items.length === 0 && places.length === 0
  const lastNoResult = useRef("")
  useEffect(() => {
    const q = text.trim()
    if (open && empty && q.length >= 2 && lastNoResult.current !== q) {
      lastNoResult.current = q
      track("route_search_no_result", { query: q.slice(0, 50), field: label })
    }
  }, [open, empty, text, label])

  return (
    <div className="relative">
      <div className="grid gap-1.5 sm:grid-cols-[112px_1fr] sm:items-start sm:gap-3">
        <div className="flex items-center gap-1.5 pt-0 text-sm font-bold text-slate-700 sm:pt-3">
          <span className="inline-block h-4 w-1 shrink-0 rounded bg-primary" aria-hidden />
          {label}
          {onRemove && (
            <button
              type="button"
              aria-label="経由地を削除"
              onClick={onRemove}
              className="ml-1 flex size-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100"
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
        <div className="min-w-0">
          {value ? (
            <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-base font-bold leading-snug text-slate-900">
                  {value.placeName ?? value.node.name}
                </div>
                <div className="truncate text-xs text-slate-500">
                  {value.placeName
                    ? `最寄りIC：${value.node.name}（${value.node.route_name}）`
                    : `${value.node.route_name}（${KIND_LABEL[value.node.kind] ?? value.node.kind}）`}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`${label}をクリア`}
                className="shrink-0 bg-white text-slate-600"
                onClick={() => {
                  onChange(null)
                  setText("")
                }}
              >
                <X className="size-4" />
                変更
              </Button>
            </div>
          ) : (
            <Input
              value={text}
              placeholder={placeholder}
              aria-label={label}
              className="h-11 rounded-md border-slate-300 bg-white px-3 text-base shadow-none placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-primary/40"
              onChange={(e) => {
                setText(e.target.value)
                setOpen(true)
                search(e.target.value)
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
            />
          )}
        </div>
      </div>
      {open && !value && text.trim() && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg sm:left-[124px]">
          {placeError ? (
            <div className="px-4 py-3 text-sm text-slate-500">{placeError}</div>
          ) : empty ? (
            <div className="px-4 py-3 text-sm text-slate-500">
              見つかりませんでした。地名やIC名でお試しください。
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto py-1.5">
              {places.length > 0 && (
                <>
                  <div className="bg-slate-50 px-4 py-1.5 text-[11px] font-bold tracking-wider text-slate-500">
                    地名・施設
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {places.map((pl, i) => (
                      <li key={`${pl.name}-${i}`}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-blue-50/60"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => pickPlace(pl)}
                        >
                          <MapPin className="size-[18px] shrink-0 text-rose-500" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-medium text-slate-800">
                              {pl.name}
                            </span>
                            <span className="block truncate text-xs text-slate-500">
                              {pl.display}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {items.length > 0 && (
                <>
                  <div className="bg-slate-50 px-4 py-1.5 text-[11px] font-bold tracking-wider text-slate-500">
                    IC
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {items.map((n) => (
                      <li key={n.node_id}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-blue-50/60"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            track("select_ic", { search_type: "ic", field: label })
                            onChange({ node: n })
                            setOpen(false)
                          }}
                        >
                          <MapPin className="size-[18px] shrink-0 text-primary" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-medium text-slate-800">
                              {n.name}
                            </span>
                            <span className="block truncate text-xs text-slate-500">
                              {n.route_name}
                            </span>
                          </span>
                          <Badge variant="secondary" className="shrink-0">
                            {KIND_LABEL[n.kind] ?? n.kind}
                          </Badge>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {loading && (
                <div className="flex items-center gap-2 px-4 py-3 text-sm text-slate-500">
                  <Loader2 className="size-4 animate-spin" /> 検索中…
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ---------- combine legs ----------
function sumNullable(a: number | null, b: number | null) {
  if (a == null || b == null) return null
  return a + b
}
function combine(a: FareResponse, b: FareResponse): FareResponse {
  const breakdown = [...a.breakdown]
  for (const row of b.breakdown) {
    const found = breakdown.find((r) => r.route_id === row.route_id)
    if (found) {
      found.km = found.km == null || row.km == null ? null : found.km + row.km
      found.fare_share += row.fare_share
    } else breakdown.push({ ...row })
  }
  return {
    ...a,
    to: b.to,
    distance_km: sumNullable(a.distance_km, b.distance_km),
    fares: {
      normal: sumNullable(a.fares.normal, b.fares.normal),
      etc: sumNullable(a.fares.etc, b.fares.etc),
      midnight: sumNullable(a.fares.midnight, b.fares.midnight),
      holiday: sumNullable(a.fares.holiday, b.fares.holiday),
    },
    applied: {
      etc: sumNullable(a.applied.etc, b.applied.etc),
      basis: a.applied.basis === b.applied.basis ? a.applied.basis : "etc_normal",
    },
    breakdown,
    passed: [...a.passed, ...b.passed.slice(1)],
  }
}

// ---------- 結果ページへの遷移 ----------
function placeParams(prefix: string, place: SelectedPlace, params: URLSearchParams) {
  params.set(`${prefix}Id`, place.node.node_id)
  params.set(`${prefix}Name`, place.node.name)
  if (place.node.route_name) params.set(`${prefix}Route`, place.node.route_name)
  if (place.node.kind) params.set(`${prefix}Kind`, place.node.kind)
  if (place.placeName) params.set(`${prefix}Place`, place.placeName)
}

export function buildResultHref(
  from: SelectedPlace,
  via: SelectedPlace | null,
  to: SelectedPlace,
  conditions: {
    vehicle: string
    departure: string
    fuelEconomy: string
    fuelPrice: string
    people: string
  },
) {
  const params = new URLSearchParams()
  placeParams("from", from, params)
  if (via) placeParams("via", via, params)
  placeParams("to", to, params)
  params.set("vehicle", conditions.vehicle)
  params.set("departure", conditions.departure)
  params.set("economy", conditions.fuelEconomy)
  params.set("price", conditions.fuelPrice)
  params.set("people", conditions.people)
  return `/result/?${params.toString()}`
}


// ---------- 結果ページ ----------
export function FareResult({
  from,
  via,
  to,
  vehicle,
  departure,
  fuelEconomy,
  fuelPrice,
  people: initialPeople,
}: {
  from: SelectedPlace
  via: SelectedPlace | null
  to: SelectedPlace
  vehicle: string
  departure: string
  fuelEconomy: string
  fuelPrice: string
  people: string
}) {
  const router = useRouter()
  const [addresses, setAddresses] = useState<Record<string, string>>({})
  useEffect(() => {
    fetch("/node-address.json")
      .then((r) => r.json())
      .then(setAddresses)
      .catch(() => {})
  }, [])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<FareResponse | null>(null)

  function goBack() {
    if (typeof window !== "undefined" && window.history.length > 1) router.back()
    else router.push("/")
  }

  useEffect(() => {
    let cancelled = false
    async function fetchLeg(f: NodeItem, t: NodeItem): Promise<FareResponse> {
      const q = new URLSearchParams({
        from: f.node_id,
        to: t.node_id,
        class: vehicle,
        departure: departureIso(departure),
      })
      const res = await fetch(`/api/fare?${q.toString()}`)
      const data = (await res.json()) as FareResponse & { error?: string; reason?: string }
      if (!res.ok) {
        throw new Error(
          res.status === 404
            ? "この区間の料金データが見つかりませんでした。区間を変えてお試しください。"
            : `計算に失敗しました（${res.status}）`,
        )
      }
      return data
    }
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const r = via
          ? combine(await fetchLeg(from.node, via.node), await fetchLeg(via.node, to.node))
          : await fetchLeg(from.node, to.node)
        if (cancelled) return
        setResult(r)
        try {
          const item: HistoryItem = {
            from: from.node,
            via: via?.node ?? null,
            to: to.node,
            at: Date.now(),
          }
          const raw = localStorage.getItem("routesearch-history")
          const prev = raw ? (JSON.parse(raw) as HistoryItem[]) : []
          const next = [
            item,
            ...prev.filter(
              (h) =>
                !(
                  h.from.node_id === item.from.node_id &&
                  h.to.node_id === item.to.node_id &&
                  (h.via?.node_id ?? "") === (item.via?.node_id ?? "")
                ),
            ),
          ].slice(0, 8)
          localStorage.setItem("routesearch-history", JSON.stringify(next))
        } catch {}
      } catch (e) {
        if (cancelled) return
        setResult(null)
        setError(e instanceof Error ? e.message : "計算に失敗しました。")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from.node.node_id, via?.node.node_id, to.node.node_id, vehicle, departure])

  const minutes =
    result?.distance_km != null ? Math.round((result.distance_km / 84) * 60) : null


  const departureLabel = (() => {
    const d = new Date(departure)
    if (Number.isNaN(d.getTime())) return departure.replace("T", " ")
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}-発`
  })()
  const arrivalLabel = (() => {
    if (minutes == null) return null
    const d = new Date(departure)
    if (Number.isNaN(d.getTime())) return null
    const a = new Date(d.getTime() + minutes * 60000)
    return `${String(a.getHours()).padStart(2, "0")}:${String(a.getMinutes()).padStart(2, "0")}頃`
  })()
  const durationLabel =
    minutes == null
      ? "—"
      : `約${Math.floor(minutes / 60)}時間${minutes % 60 ? `${minutes % 60}分` : ""}`

  const routeLabel = `${from.placeName ?? from.node.name} → ${via ? `${via.placeName ?? via.node.name} → ` : ""}${to.placeName ?? to.node.name}`
  const heading = (
    <div>
      <button
        type="button"
        onClick={goBack}
        className="flex items-center gap-0.5 text-sm font-bold text-primary hover:underline"
      >
        <ChevronLeft className="size-4" />
        検索条件を変更する
      </button>
      <h1 className="mt-2 border-l-4 border-primary pl-2.5 text-xl font-extrabold leading-snug text-[#0f2a52] sm:text-2xl">
        検索結果
      </h1>
      <p className="mt-1.5 text-sm text-slate-600">
        <strong className="text-slate-900">{routeLabel}</strong>
        <span className="ml-2">{departureLabel}</span>
      </p>
    </div>
  )

  if (loading) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        {heading}
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="size-4 animate-spin" /> 計算中…
        </p>
        <Skeleton className="h-24 rounded-md" />
        <Skeleton className="h-40 rounded-md" />
        <Skeleton className="h-32 rounded-md" />
      </div>
    )
  }

  if (error || !result) {
    return (
      <div className="flex flex-col gap-4">
        {heading}
        <Alert variant="destructive" className="rounded-md bg-white">
          <AlertTitle>計算できませんでした</AlertTitle>
          <AlertDescription>{error ?? "計算に失敗しました。"}</AlertDescription>
        </Alert>
        <Button type="button" className="h-11 w-full rounded-md font-bold sm:w-auto sm:px-8" onClick={goBack}>
          入力に戻る
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {heading}
      <FareResultView
        data={{
          fromName: from.placeName ?? from.node.name,
          fromSub: from.placeName ? `最寄りIC：${from.node.name}` : addresses[from.node.node_id],
          viaName: via ? (via.placeName ?? via.node.name) : undefined,
          toName: to.placeName ?? to.node.name,
          toSub: to.placeName ? `最寄りIC：${to.node.name}` : addresses[to.node.node_id],
          vehicleLabel: VEHICLES.find((v) => v.value === vehicle)?.label ?? vehicle,
          distanceKm: result.distance_km,
          fares: result.fares,
          appliedEtc: result.applied.etc,
          breakdown: result.breakdown,
          passed: result.passed,
          timeLabel: `${departure.slice(11, 16)} → ${arrivalLabel ?? "—"}（${durationLabel}・概算）`,
          fuelEconomy,
          fuelPrice,
          initialPeople: initialPeople,
        }}
      />
      <p className="text-xs leading-relaxed text-slate-500">
        ※料金は目安です。実際の料金は道路事業者の公式情報をご確認ください。所要時間は距離からの概算です。
      </p>
    </div>
  )
}

// ---------- 入力ページ ----------
export default function Calculator() {
  const router = useRouter()
  const [from, setFrom] = useState<Place>(null)
  const [via, setVia] = useState<Place>(null)
  const [showVia, setShowVia] = useState(false)
  const [to, setTo] = useState<Place>(null)
  const [vehicle, setVehicle] = useState<string>("ordinary")
  const [departure, setDeparture] = useState(() => localInputValue(new Date()))
  const [fuelEconomy, setFuelEconomy] = useState("15.0")
  const [fuelPrice, setFuelPrice] = useState("170")
  const [people, setPeople] = useState("1")
  const [history, setHistory] = useState<HistoryItem[]>([])

  useEffect(() => {
    try {
      const raw = localStorage.getItem("routesearch-history")
      if (raw) setHistory(JSON.parse(raw) as HistoryItem[])
      const saved = localStorage.getItem("routesearch-settings")
      if (saved) {
        const s = JSON.parse(saved) as Record<string, string>
        if (s.fuelEconomy) setFuelEconomy(s.fuelEconomy)
        if (s.fuelPrice) setFuelPrice(s.fuelPrice)
        if (s.people) setPeople(s.people)
        if (s.vehicle) setVehicle(s.vehicle)
      }
      // 結果ページから戻ったときに入力を復元する
      const input = sessionStorage.getItem("routesearch-input")
      if (input) {
        const s = JSON.parse(input) as {
          from?: SelectedPlace | null
          via?: SelectedPlace | null
          showVia?: boolean
          to?: SelectedPlace | null
          vehicle?: string
          departure?: string
          fuelEconomy?: string
          fuelPrice?: string
          people?: string
        }
        if (s.from?.node?.node_id) setFrom(s.from)
        if (s.via?.node?.node_id) setVia(s.via)
        if (typeof s.showVia === "boolean") setShowVia(s.showVia)
        if (s.to?.node?.node_id) setTo(s.to)
        if (s.vehicle) setVehicle(s.vehicle)
        if (s.departure) setDeparture(s.departure)
        if (s.fuelEconomy) setFuelEconomy(s.fuelEconomy)
        if (s.fuelPrice) setFuelPrice(s.fuelPrice)
        if (s.people) setPeople(s.people)
      }
    } catch {}
  }, [])

  // 経由地の行を開いたままでも、未選択なら経由地なしとして計算できる
  const ready = !!from && !!to

  function navigate(f: Place, v: Place, t: Place) {
    if (!f || !t) return
    try {
      sessionStorage.setItem(
        "routesearch-input",
        JSON.stringify({
          from: f,
          via: v,
          showVia: !!v,
          to: t,
          vehicle,
          departure,
          fuelEconomy,
          fuelPrice,
          people,
        }),
      )
      localStorage.setItem(
        "routesearch-settings",
        JSON.stringify({ fuelEconomy, fuelPrice, people, vehicle }),
      )
    } catch {}
    track("route_search", {
      vehicle_class: vehicle,
      has_via: v ? "yes" : "no",
      search_type: f.placeName || t.placeName ? "place" : "ic",
    })
    router.push(
      buildResultHref(f, v, t, { vehicle, departure, fuelEconomy, fuelPrice, people }),
    )
  }

  return (
    <div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-[0_1px_4px_rgba(15,42,82,0.08)]">
      <h1 className="flex items-center gap-2 bg-[#0f2a52] px-4 py-3 text-base font-extrabold text-white">
        <Search className="size-5" />
        高速料金検索
      </h1>

      <div className="flex flex-col gap-5 px-4 py-5 sm:px-6">
        {/* 出発地・経由地・到着地 */}
        <section aria-label="出発地と到着地" className="relative flex flex-col gap-4">
          <IcPicker label="出発地" value={from} onChange={setFrom} placeholder="地名・施設名・IC名を入力" />
          {showVia ? (
            <IcPicker
              label="経由地"
              value={via}
              onChange={setVia}
              placeholder="経由する地名・施設名・IC名を入力"
              onRemove={() => {
                setShowVia(false)
                setVia(null)
              }}
            />
          ) : (
            <div className="sm:pl-[124px]">
              <button
                type="button"
                className="flex items-center gap-1 text-sm font-bold text-primary hover:underline"
                onClick={() => setShowVia(true)}
              >
                <Plus className="size-4" />
                経由地を追加
              </button>
            </div>
          )}
          <IcPicker label="到着地" value={to} onChange={setTo} placeholder="地名・施設名・IC名を入力" />
          <div className="sm:pl-[124px]">
            <button
              type="button"
              className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
              onClick={() => {
                setFrom(to)
                setTo(from)
              }}
            >
              <ArrowDownUp className="size-4" />
              出発地と到着地を入れ替え
            </button>
          </div>
        </section>

        <hr className="border-slate-200" />

        {/* 検索条件 */}
        <section aria-label="検索条件" className="flex flex-col gap-4">
          <div className="grid gap-1.5 sm:grid-cols-[112px_1fr] sm:items-start sm:gap-3">
            <span className="flex items-center gap-1.5 text-sm font-bold text-slate-700 sm:pt-2">
              <span className="inline-block h-4 w-1 shrink-0 rounded bg-primary" aria-hidden />
              車種
            </span>
            <ToggleGroup
              value={[vehicle]}
              onValueChange={(v: string[]) => { if (v[0]) { setVehicle(v[0]); track("vehicle_select", { vehicle_class: v[0] }) } }}
              spacing={0}
              className="grid w-full grid-cols-5 overflow-hidden rounded-md border border-slate-300"
              aria-label="車種"
            >
              {VEHICLES.map((v) => (
                <ToggleGroupItem
                  key={v.value}
                  value={v.value}
                  className="h-10 rounded-none border-r border-slate-200 bg-white px-0 text-[13px] font-medium text-slate-600 last:border-r-0 hover:bg-slate-50 data-[pressed]:bg-[#0f2a52]! data-[pressed]:font-bold data-[pressed]:text-white!"
                >
                  {v.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-[112px_1fr] sm:items-center sm:gap-3">
            <label htmlFor="departure" className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
              <span className="inline-block h-4 w-1 shrink-0 rounded bg-primary" aria-hidden />
              出発日時
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="departure"
                type="datetime-local"
                value={departure}
                onChange={(e) => setDeparture(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-md border-slate-300 bg-white tabular-nums shadow-none sm:max-w-xs"
              />
              <button
                type="button"
                className="shrink-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-primary transition-colors hover:bg-slate-50"
                onClick={() => setDeparture(localInputValue(new Date()))}
              >
                現在時刻
              </button>
            </div>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-[112px_1fr] sm:items-start sm:gap-3">
            <span className="flex items-center gap-1.5 text-sm font-bold text-slate-700 sm:pt-2">
              <span className="inline-block h-4 w-1 shrink-0 rounded bg-primary" aria-hidden />
              その他
            </span>
            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  id: "economy",
                  label: "燃費",
                  unit: "km/L",
                  value: fuelEconomy,
                  set: setFuelEconomy,
                  step: "0.1",
                  mode: "decimal" as const,
                },
                {
                  id: "fuel-price",
                  label: "ガソリン価格",
                  unit: "円/L",
                  value: fuelPrice,
                  set: setFuelPrice,
                  step: "1",
                  mode: "numeric" as const,
                },
                {
                  id: "people",
                  label: "人数",
                  unit: "人",
                  value: people,
                  set: setPeople,
                  step: "1",
                  mode: "numeric" as const,
                },
              ].map((f) => (
                <div key={f.id}>
                  <label htmlFor={f.id} className="mb-1 block text-xs font-bold text-slate-500">
                    {f.label}
                  </label>
                  <div className="flex items-center gap-1">
                    <Input
                      id={f.id}
                      type="number"
                      inputMode={f.mode}
                      step={f.step}
                      min={1}
                      value={f.value}
                      onChange={(e) => f.set(e.target.value)}
                      className="h-11 w-full min-w-0 rounded-md border-slate-300 bg-white text-right font-bold tabular-nums shadow-none"
                    />
                    <span className="shrink-0 text-xs text-slate-500">{f.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div>
          <Button
            type="button"
            className="h-12 w-full rounded-md text-base font-extrabold shadow-none sm:mx-auto sm:flex sm:max-w-md"
            disabled={!ready}
            onClick={() => navigate(from, showVia ? via : null, to)}
          >
            <Search data-icon="inline-start" />
            料金を計算する
          </Button>
          {!ready && (
            <p className="mt-2 text-center text-xs text-slate-500">
              出発地と到着地を選ぶと計算できます
            </p>
          )}
        </div>

        {/* 人気区間・履歴 */}
        <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
          <section aria-label="人気の区間">
            <h2 className="text-sm font-extrabold text-[#0f2a52]">人気の区間</h2>
            <ul className="mt-1.5 flex flex-col">
              {PRESETS.map((p) => (
                <li key={p.label}>
                  <button
                    type="button"
                    className="py-1 text-left text-sm font-medium text-primary hover:underline"
                    onClick={() => {
                      setFrom({ node: p.from })
                      setTo({ node: p.to })
                      setShowVia(false)
                      setVia(null)
                      navigate({ node: p.from }, null, { node: p.to })
                    }}
                  >
                    {p.label}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {history.length > 0 && (
            <section aria-label="検索履歴">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#0f2a52]">
                <History className="size-4" />
                検索履歴
              </h2>
              <ul className="mt-1.5 flex flex-col">
                {history.map((h) => (
                  <li key={`${h.from.node_id}-${h.via?.node_id ?? ""}-${h.to.node_id}`}>
                    <button
                      type="button"
                      className="py-1 text-left text-sm font-medium text-primary hover:underline"
                      onClick={() => {
                        setFrom({ node: h.from })
                        setTo({ node: h.to })
                        setVia(h.via ? { node: h.via } : null)
                        setShowVia(!!h.via)
                        navigate({ node: h.from }, h.via ? { node: h.via } : null, { node: h.to })
                      }}
                    >
                      {h.from.name} → {h.via ? `${h.via.name} → ` : ""}
                      {h.to.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
