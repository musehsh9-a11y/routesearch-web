"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowDownUp,
  Car,
  ChevronDown,
  ChevronLeft,
  Clock,
  Fuel,
  History,
  Loader2,
  MapPin,
  Plus,
  Route,
  Search,
  Share2,
  Trash2,
  Users,
  X,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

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
    km: number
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
      .then((rows: [string, string, string, string, number, number][]) =>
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
  dotClass,
  value,
  onChange,
  placeholder,
  onRemove,
}: {
  label: string
  dotClass: string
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
      onChange({ node: best.node, placeName: place.name })
      setOpen(false)
    } finally {
      setLoadingNearest(false)
    }
  }

  const loading = loadingIc || loadingPlace || loadingNearest
  const empty = !loading && items.length === 0 && places.length === 0

  return (
    <div className="relative">
      <div className="flex items-start gap-3.5">
        <span className="mt-[7px] flex w-3 shrink-0 justify-center">
          <span className="size-2.5 rounded-full bg-slate-400" />
        </span>
        <div className="min-w-0 flex-1 pr-10">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500">
            {label}
            {onRemove && (
              <button
                type="button"
                aria-label="経由地を削除"
                onClick={onRemove}
                className="flex size-6 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 active:bg-slate-300"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
          {value ? (
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1 py-0.5">
                <div className="truncate text-xl font-bold leading-snug tracking-tight text-slate-800">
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
                variant="ghost"
                size="icon"
                aria-label={`${label}をクリア`}
                className="size-8 shrink-0 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
                onClick={() => {
                  onChange(null)
                  setText("")
                }}
              >
                <X className="size-4" />
              </Button>
            </div>
          ) : (
            <Input
              value={text}
              placeholder={placeholder}
              aria-label={label}
              className="mt-1 h-11 rounded-xl border-0 bg-[#f2f2f7] px-3.5 text-base font-medium shadow-none placeholder:font-normal placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-primary/40"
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
        <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-black/[0.06]">
          {placeError ? (
            <div className="px-5 py-4 text-sm text-slate-500">{placeError}</div>
          ) : empty ? (
            <div className="px-5 py-4 text-sm text-slate-500">
              見つかりませんでした。地名やIC名でお試しください。
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto py-1.5">
              {places.length > 0 && (
                <>
                  <div className="px-5 pb-1 pt-2.5 text-[11px] font-bold tracking-wider text-slate-400">
                    地名・施設
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {places.map((pl, i) => (
                      <li key={`${pl.name}-${i}`}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-slate-50 active:bg-slate-100"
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
                  <div className="px-5 pb-1 pt-2.5 text-[11px] font-bold tracking-wider text-slate-400">
                    IC
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {items.map((n) => (
                      <li key={n.node_id}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-slate-50 active:bg-slate-100"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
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
                <div className="flex items-center gap-2 px-5 py-3.5 text-sm text-slate-500">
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
      found.km += row.km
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

const BASIS_LABEL: Record<string, string> = {
  midnight: "深夜割引 30%OFF",
  holiday: "休日割引 30%OFF",
  etc_normal: "ETC通常料金",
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
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<FareResponse | null>(null)
  const [tab, setTab] = useState("etc")
  const [people, setPeople] = useState(initialPeople)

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
        setTab("etc")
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

  const toll = tab === "normal" ? result?.fares.normal : result?.applied.etc
  const economy = parseFloat(fuelEconomy) || 0
  const price = parseFloat(fuelPrice) || 0
  const gasoline =
    result?.distance_km != null && economy > 0
      ? Math.round((result.distance_km / economy) * price)
      : null
  const total = toll != null ? toll + (gasoline ?? 0) : null
  const peopleCount = Math.max(1, Math.min(99, parseInt(people) || 1))
  const perPerson = total != null ? Math.ceil(total / peopleCount) : null
  const minutes =
    result?.distance_km != null ? Math.round((result.distance_km / 84) * 60) : null

  async function share() {
    if (!result) return
    const text = `${from.placeName ?? from.node.name} → ${via ? `${via.placeName ?? via.node.name} → ` : ""}${to.placeName ?? to.node.name}\n高速料金（${tab === "normal" ? "通常" : "ETC"}）：${yen(toll)}\nガソリン代：${yen(gasoline)}\n合計：${yen(total)}\n距離：${kmText(result.distance_km)}`
    try {
      if (navigator.share) await navigator.share({ title: "高速料金計算", text })
      else await navigator.clipboard.writeText(text)
    } catch {}
  }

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

  const heading = (
    <div className="flex items-center gap-1 px-1">
      <button
        type="button"
        aria-label="入力に戻る"
        onClick={goBack}
        className="-ml-2 flex size-9 shrink-0 items-center justify-center rounded-full text-primary transition-colors hover:bg-white active:bg-slate-100"
      >
        <ChevronLeft className="size-7" />
      </button>
      <h2 className="text-[28px] font-extrabold tracking-tight text-slate-900">Result</h2>
    </div>
  )

  if (loading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        {heading}
        <p className="flex items-center gap-2 px-1 text-sm text-slate-500">
          <Loader2 className="size-4 animate-spin" /> 計算中…
        </p>
        <Skeleton className="h-14 rounded-[20px] bg-white" />
        <Skeleton className="h-28 rounded-[20px] bg-white" />
        <Skeleton className="h-24 rounded-[20px] bg-white" />
      </div>
    )
  }

  if (error || !result) {
    return (
      <div className="flex flex-col gap-3">
        {heading}
        <Alert variant="destructive" className="rounded-[20px] border-0 bg-white">
          <AlertTitle>計算できませんでした</AlertTitle>
          <AlertDescription>{error ?? "計算に失敗しました。"}</AlertDescription>
        </Alert>
        <Button
          type="button"
          className="h-[52px] w-full rounded-full text-[17px] font-bold shadow-none"
          onClick={goBack}
        >
          入力に戻る
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">

          <div className="flex items-center gap-1 px-1">
            <button
              type="button"
              aria-label="入力に戻る"
              onClick={goBack}
              className="-ml-2 flex size-9 shrink-0 items-center justify-center rounded-full text-primary transition-colors hover:bg-white active:bg-slate-100"
            >
              <ChevronLeft className="size-7" />
            </button>
            <h2 className="text-[28px] font-extrabold tracking-tight text-slate-900">
              Result
            </h2>
            <p className="ml-auto shrink-0 text-[13px] font-medium text-slate-600">
              {departureLabel}
            </p>
          </div>

          <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
            <TabsList
              variant="line"
              className="grid h-auto w-full grid-cols-3 gap-0 border-b border-slate-200 bg-transparent p-0"
            >
              {[
                { value: "etc", label: "ETC", amount: result.applied.etc },
                { value: "etc2", label: "ETC2.0", amount: result.applied.etc },
                { value: "normal", label: "通常", amount: result.fares.normal },
              ].map((t) => (
                <TabsTrigger
                  key={t.value}
                  value={t.value}
                  className="relative flex-col gap-0.5 rounded-none px-1 pb-2.5 pt-1 text-slate-500 after:hidden data-active:bg-transparent data-active:text-slate-900"
                >
                  <span className="text-[13px] font-semibold">{t.label}</span>
                  <span className="text-[15px] font-bold tabular-nums">
                    {yen(t.amount)}
                  </span>
                  {tab === t.value && (
                    <span
                      aria-hidden
                      className="absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                    />
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="flex items-center justify-center gap-10 pb-1 pt-3">
            <a
              href="#breakdown"
              className="flex flex-col items-center gap-0.5 text-primary hover:opacity-70"
            >
              <span className="text-lg font-semibold leading-none">$</span>
              <span className="text-xs font-medium">料金内訳</span>
            </a>
            <button
              type="button"
              onClick={share}
              className="flex flex-col items-center gap-0.5 text-primary hover:opacity-70"
            >
              <Share2 className="size-[18px]" />
              <span className="text-xs font-medium">シェア</span>
            </button>
            {tab !== "normal" && (
              <Badge className="rounded-full">{BASIS_LABEL[result.applied.basis] ?? "ETC料金"}</Badge>
            )}
          </div>

          <section
            aria-label="区間"
            className="relative rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
          >
            <span
              aria-hidden
              className="absolute bottom-9 left-[25px] top-9 border-l-2 border-dotted border-slate-300"
            />
            <div className="relative flex flex-col gap-3">
              {[
                { label: "From", place: from },
                ...(via ? [{ label: "Via", place: via }] : []),
                { label: "To", place: to },
              ].map((row) => (
                <div key={row.label} className="flex items-start gap-3.5">
                  <span className="mt-[7px] flex w-3 shrink-0 justify-center">
                    <span className="size-2.5 rounded-full bg-slate-400" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold tracking-wide text-slate-500">
                      {row.label}
                    </div>
                    <div className="truncate text-lg font-bold leading-snug tracking-tight text-slate-800">
                      {row.place?.placeName ?? row.place?.node.name}
                    </div>
                    {row.place?.placeName && (
                      <div className="truncate text-xs text-slate-500">
                        最寄りIC：{row.place.node.name}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="rounded-[16px] bg-[#232a3d] px-5 py-3.5 text-[15px] font-medium text-white">
            {departure.slice(11, 16)} → {arrivalLabel ?? "—"}（{durationLabel}）・
            {result.distance_km != null ? `${Math.round(result.distance_km)}km` : "—"}
          </div>

          <section
            aria-label="合計金額"
            className="flex items-center justify-between gap-4 rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
          >
            <div>
              <div className="text-[32px] font-extrabold leading-none tabular-nums tracking-tight text-slate-800">
                {total != null ? total.toLocaleString("ja-JP") : "—"}
              </div>
              <div className="mt-1.5 text-xs font-medium text-slate-500">合計金額</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg text-slate-400">÷</span>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                aria-label="人数"
                value={people}
                onChange={(e) => setPeople(e.target.value)}
                className="h-11 w-16 rounded-xl border-slate-200 text-center text-base font-bold tabular-nums shadow-none"
              />
            </div>
          </section>

          <section
            aria-label="一人あたり"
            className="rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
          >
            <div className="text-[32px] font-extrabold leading-none tabular-nums tracking-tight text-slate-800">
              {perPerson != null ? perPerson.toLocaleString("ja-JP") : "—"}
            </div>
            <div className="mt-1.5 text-xs font-medium text-slate-500">
              一人あたり（{peopleCount}人・切り上げ）
            </div>
          </section>

          <section
            id="breakdown"
            aria-label="内訳"
            className="scroll-mt-20 rounded-[20px] bg-white px-5 py-2 shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
          >
            <dl className="divide-y divide-slate-100">
              <div className="flex items-center gap-3 py-3.5">
                <span aria-hidden className="size-3.5 shrink-0 rounded-[4px] bg-primary" />
                <dt className="flex-1 text-[15px] font-medium text-slate-800">
                  高速料金（{tab === "normal" ? "通常" : tab === "etc2" ? "ETC2.0" : "ETC"}）
                </dt>
                <dd className="text-[15px] font-bold tabular-nums text-slate-800">
                  {yen(toll)}
                </dd>
              </div>
              <div className="flex items-center gap-3 py-3.5">
                <span aria-hidden className="size-3.5 shrink-0 rounded-[4px] bg-cyan-400" />
                <dt className="flex-1 text-[15px] font-medium text-slate-800">
                  ガソリン代
                  <span className="block text-xs font-normal text-slate-500">
                    {kmText(result.distance_km)} ÷ {fuelEconomy}km/L × {fuelPrice}円/L
                  </span>
                </dt>
                <dd className="text-[15px] font-bold tabular-nums text-slate-800">
                  {yen(gasoline)}
                </dd>
              </div>
              {[
                ["通常料金", result.fares.normal],
                ["ETC料金（割引前）", result.fares.etc],
                ["深夜割引料金", result.fares.midnight],
                ["休日割引料金", result.fares.holiday],
              ].map(([label, value]) => (
                <div key={label as string} className="flex items-center gap-3 py-3">
                  <span aria-hidden className="size-3.5 shrink-0" />
                  <dt className="flex-1 text-sm text-slate-500">{label}</dt>
                  <dd className="text-sm tabular-nums text-slate-600">
                    {yen(value as number | null)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {result.breakdown.length > 0 && (
            <details className="group rounded-[20px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
              <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-[15px] font-bold text-slate-800 [&::-webkit-details-marker]:hidden">
                道路別の内訳・通過IC
                <ChevronDown className="size-4 text-slate-400 transition-transform group-open:rotate-180" />
              </summary>
              <div className="flex flex-col gap-2.5 border-t border-slate-100 px-5 py-4 text-sm">
                {result.breakdown.map((r) => (
                  <div key={r.route_id} className="flex justify-between gap-3">
                    <span className="font-medium text-slate-700">{r.route_name}</span>
                    <span className="tabular-nums text-slate-500">
                      {r.km.toFixed(1)} km
                    </span>
                  </div>
                ))}
                <p className="border-t border-slate-100 pt-3 leading-relaxed text-slate-500">
                  {result.passed.map((p) => p.name).join(" → ")}
                </p>
              </div>
            </details>
          )}
          <p className="px-1 text-xs leading-relaxed text-slate-500">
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
    router.push(
      buildResultHref(f, v, t, { vehicle, departure, fuelEconomy, fuelPrice, people }),
    )
  }

  return (
    <div className="flex flex-col gap-3">

      {/* ルートカード（アプリの入力画面） */}
      <section
        aria-label="出発地と到着地"
        className="relative rounded-[20px] bg-white px-5 py-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
      >
        <div className="relative flex flex-col gap-4">
          <span
            aria-hidden
            className="absolute bottom-8 left-[5px] top-8 border-l-2 border-dotted border-slate-300"
          />
          <IcPicker label="From" dotClass="" value={from} onChange={setFrom} placeholder="地名・施設名・IC名" />
          {showVia ? (
            <IcPicker
              label="Via"
              dotClass=""
              value={via}
              onChange={setVia}
              placeholder="経由する地名・IC名"
              onRemove={() => {
                setShowVia(false)
                setVia(null)
              }}
            />
          ) : (
            <button
              type="button"
              className="flex items-center gap-3.5 py-0.5 text-left"
              onClick={() => setShowVia(true)}
            >
              <span className="flex w-3 shrink-0 justify-center">
                <Plus className="size-4 text-slate-400" />
              </span>
              <span className="text-[15px] font-medium text-slate-500">
                経由地を追加
              </span>
            </button>
          )}
          <IcPicker label="To" dotClass="" value={to} onChange={setTo} placeholder="地名・施設名・IC名" />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="出発と到着を入れ替え"
          className="absolute right-4 top-1/2 size-10 -translate-y-1/2 rounded-full bg-[#f2f2f7] text-slate-700 shadow-none hover:bg-slate-200"
          onClick={() => {
            setFrom(to)
            setTo(from)
          }}
        >
          <ArrowDownUp className="size-5" />
        </Button>
      </section>

      {/* 条件カード（iOS設定画面風のグループドリスト） */}
      <section
        aria-label="検索条件"
        className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
      >
        <div className="px-5 py-4">
          <div className="mb-2.5 flex items-center gap-2 text-[13px] font-bold text-slate-500">
            <Car className="size-4 text-primary" /> 車種
          </div>
          <ToggleGroup
            value={[vehicle]}
            onValueChange={(v: string[]) => v[0] && setVehicle(v[0])}
            spacing={0}
            className="grid w-full grid-cols-5 rounded-[10px] bg-[#e9e9ee] p-[3px]"
            aria-label="車種"
          >
            {VEHICLES.map((v) => (
              <ToggleGroupItem
                key={v.value}
                value={v.value}
                className="h-8 rounded-lg px-0 text-[13px] font-medium text-slate-600 data-[pressed]:bg-white! data-[pressed]:font-bold data-[pressed]:text-slate-900 data-[pressed]:shadow-sm"
              >
                {v.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="mx-5 border-t border-slate-100" />
        <div className="flex items-center gap-3 px-5 py-3.5">
          <span className="flex shrink-0 items-center gap-2 text-[15px] font-medium text-slate-800">
            <Clock className="size-[18px] text-primary" /> 出発日時
          </span>
          <Input
            id="departure"
            type="datetime-local"
            aria-label="出発日時"
            value={departure}
            onChange={(e) => setDeparture(e.target.value)}
            className="ml-auto h-10 min-w-0 flex-1 border-0 bg-transparent px-0 text-right text-sm tabular-nums shadow-none focus-visible:ring-0"
          />
          <button
            type="button"
            className="shrink-0 text-sm font-medium text-primary hover:opacity-70"
            onClick={() => setDeparture(localInputValue(new Date()))}
          >
            現在時刻
          </button>
        </div>
        <div className="mx-5 border-t border-slate-100" />
        <div className="grid grid-cols-3 divide-x divide-slate-100">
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
            <div key={f.id} className="px-4 py-3.5">
              <label
                htmlFor={f.id}
                className="flex items-center gap-1 text-xs font-bold text-slate-500"
              >
                {f.id === "economy" && <Fuel className="size-3.5 text-primary" />}
                {f.id === "people" && <Users className="size-3.5 text-primary" />}
                {f.label}
              </label>
              <div className="mt-1 flex items-baseline gap-1">
                <Input
                  id={f.id}
                  type="number"
                  inputMode={f.mode}
                  step={f.step}
                  min={1}
                  value={f.value}
                  onChange={(e) => f.set(e.target.value)}
                  className="h-8 w-full min-w-0 border-0 bg-transparent px-0 text-lg font-bold tabular-nums text-slate-800 shadow-none focus-visible:ring-0"
                />
                <span className="shrink-0 text-xs text-slate-500">{f.unit}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <Button
        type="button"
        className="h-[52px] w-full rounded-full text-[17px] font-bold shadow-none"
        disabled={!ready}
        onClick={() => navigate(from, showVia ? via : null, to)}
      >
        <Search data-icon="inline-start" />
        料金を計算する
      </Button>
      {!ready && (
        <p className="-mt-1 text-center text-xs text-slate-500">
          出発地と到着地を選ぶと計算できます
        </p>
      )}

      {/* 人気区間・履歴：横スクロールチップ */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="shrink-0 rounded-full bg-white px-3.5 py-2 text-[13px] font-medium text-slate-700 shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-colors hover:text-primary active:bg-slate-100"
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
        ))}
        {history.map((h) => (
          <button
            key={`${h.from.node_id}-${h.via?.node_id ?? ""}-${h.to.node_id}`}
            type="button"
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[13px] font-medium text-slate-700 shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-colors hover:text-primary active:bg-slate-100"
            onClick={() => {
              setFrom({ node: h.from })
              setTo({ node: h.to })
              setVia(h.via ? { node: h.via } : null)
              setShowVia(!!h.via)
              navigate({ node: h.from }, h.via ? { node: h.via } : null, { node: h.to })
            }}
          >
            <History className="size-3.5 text-slate-400" />
            {h.from.name} → {h.via ? `${h.via.name} → ` : ""}
            {h.to.name}
          </button>
        ))}
      </div>
    </div>
  )
}
