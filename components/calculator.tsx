"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  ArrowDownUp,
  Car,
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

// ---------- types ----------
type NodeItem = {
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
type Place = { node: NodeItem; placeName?: string } | null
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

function localInputValue(d: Date) {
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
}: {
  label: string
  dotClass: string
  value: Place
  onChange: (p: Place) => void
  placeholder: string
}) {
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NodeItem[]>([])
  const [places, setPlaces] = useState<GeoPlace[]>([])
  const [nearest, setNearest] = useState<{
    place: GeoPlace
    candidates: NearestCandidate[]
  } | null>(null)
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
    setNearest(null)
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
    try {
      const candidates = await nearestIcs(place)
      setNearest({ place, candidates })
    } finally {
      setLoadingNearest(false)
    }
  }

  const loading = loadingIc || loadingPlace || loadingNearest
  const empty = !loading && items.length === 0 && places.length === 0 && !nearest

  return (
    <div className="relative">
      <div className="flex items-start gap-3">
        <span className={cn("mt-2.5 size-3 shrink-0 rounded-full ring-4 ring-primary/10", dotClass)} />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold tracking-wider text-muted-foreground">{label}</div>
          {value ? (
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 py-1">
                <div className="truncate text-lg font-bold leading-tight">
                  {value.placeName ?? value.node.name}
                </div>
                <div className="truncate text-xs text-muted-foreground">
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
                onClick={() => {
                  onChange(null)
                  setText("")
                }}
              >
                <X />
              </Button>
            </div>
          ) : (
            <Input
              value={text}
              placeholder={placeholder}
              aria-label={label}
              className="mt-1 h-11 text-base"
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
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg">
          {nearest ? (
            <>
              <div className="border-b px-4 py-2.5 text-xs font-bold text-muted-foreground">
                「{nearest.place.name}」の最寄りIC
              </div>
              {nearest.candidates.length === 0 ? (
                <div className="px-4 py-3 text-sm text-muted-foreground">
                  近くにICが見つかりませんでした。
                </div>
              ) : (
                <ul className="max-h-72 overflow-y-auto py-1">
                  {nearest.candidates.map(({ node: n, distanceKm }) => (
                    <li key={n.node_id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onChange({ node: n, placeName: nearest.place.name })
                          setOpen(false)
                        }}
                      >
                        <MapPin className="shrink-0 text-primary" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{n.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {n.route_name}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          約{distanceKm.toFixed(1)}km
                        </span>
                        <Badge variant="secondary">{KIND_LABEL[n.kind] ?? n.kind}</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : empty ? (
            <div className="px-4 py-3 text-sm text-muted-foreground">
              見つかりませんでした。地名やIC名でお試しください。
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto py-1">
              {places.length > 0 && (
                <>
                  <div className="px-4 pb-1 pt-2 text-xs font-bold text-muted-foreground">
                    地名・施設
                  </div>
                  <ul>
                    {places.map((pl, i) => (
                      <li key={`${pl.name}-${i}`}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => pickPlace(pl)}
                        >
                          <MapPin className="shrink-0 text-rose-500" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{pl.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">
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
                  <div className="px-4 pb-1 pt-2 text-xs font-bold text-muted-foreground">
                    IC
                  </div>
                  <ul>
                    {items.map((n) => (
                      <li key={n.node_id}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            onChange({ node: n })
                            setOpen(false)
                          }}
                        >
                          <MapPin className="shrink-0 text-primary" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{n.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {n.route_name}
                            </span>
                          </span>
                          <Badge variant="secondary">{KIND_LABEL[n.kind] ?? n.kind}</Badge>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {loading && (
                <div className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
                  <Loader2 className="animate-spin" /> 検索中…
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

export default function Calculator() {
  const [from, setFrom] = useState<Place>(null)
  const [via, setVia] = useState<Place>(null)
  const [showVia, setShowVia] = useState(false)
  const [to, setTo] = useState<Place>(null)
  const [vehicle, setVehicle] = useState<string>("ordinary")
  const [departure, setDeparture] = useState(() => localInputValue(new Date()))
  const [fuelEconomy, setFuelEconomy] = useState("15.0")
  const [fuelPrice, setFuelPrice] = useState("170")
  const [people, setPeople] = useState("1")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<FareResponse | null>(null)
  const [tab, setTab] = useState("etc")
  const [history, setHistory] = useState<HistoryItem[]>([])
  const resultRef = useRef<HTMLDivElement>(null)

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
    } catch {}
  }, [])

  const ready = !!from && !!to && (!showVia || !!via)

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

  async function run(f = from, v = showVia ? via : null, t = to) {
    if (!f || !t || loading) return
    setLoading(true)
    setError(null)
    try {
      const r = v
        ? combine(await fetchLeg(f.node, v.node), await fetchLeg(v.node, t.node))
        : await fetchLeg(f.node, t.node)
      setResult(r)
      setTab("etc")
      const item: HistoryItem = { from: f.node, via: v?.node ?? null, to: t.node, at: Date.now() }
      setHistory((prev) => {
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
        try {
          localStorage.setItem("routesearch-history", JSON.stringify(next))
          localStorage.setItem(
            "routesearch-settings",
            JSON.stringify({ fuelEconomy, fuelPrice, people, vehicle }),
          )
        } catch {}
        return next
      })
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50)
    } catch (e) {
      setResult(null)
      setError(e instanceof Error ? e.message : "計算に失敗しました。")
    } finally {
      setLoading(false)
    }
  }

  const toll =
    tab === "normal" ? result?.fares.normal : result?.applied.etc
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
    if (!result || !from || !to) return
    const text = `${from.placeName ?? from.node.name} → ${showVia && via ? `${via.placeName ?? via.node.name} → ` : ""}${to.placeName ?? to.node.name}\n高速料金（${tab === "normal" ? "通常" : "ETC"}）：${yen(toll)}\nガソリン代：${yen(gasoline)}\n合計：${yen(total)}\n距離：${kmText(result.distance_km)}`
    try {
      if (navigator.share) await navigator.share({ title: "高速料金計算", text })
      else await navigator.clipboard.writeText(text)
    } catch {}
  }

  return (
    <div className="flex flex-col gap-5">
      {/* 検索フォーム */}
      <Card className="overflow-hidden shadow-lg shadow-primary/5">
        <CardHeader className="border-b bg-primary/[0.04]">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Route className="text-primary" />
            高速料金を検索
          </CardTitle>
          <CardDescription>
            地名・施設名・IC名を入力して候補から選んでください。ETC・通常・割引料金をまとめて表示します。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 pt-5">
          <div className="relative flex flex-col gap-4">
            <IcPicker label="出発地" dotClass="bg-primary" value={from} onChange={setFrom} placeholder="地名・施設名・IC名（例：なんば、前橋）" />
            {showVia ? (
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <IcPicker label="経由地" dotClass="bg-amber-500" value={via} onChange={setVia} placeholder="経由する地名・IC名" />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-6"
                  aria-label="経由地を削除"
                  onClick={() => {
                    setShowVia(false)
                    setVia(null)
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start text-primary"
                onClick={() => setShowVia(true)}
              >
                <Plus data-icon="inline-start" /> 経由地を追加
              </Button>
            )}
            <IcPicker label="到着地" dotClass="bg-rose-500" value={to} onChange={setTo} placeholder="地名・施設名・IC名（例：東京駅、京都南）" />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="出発と到着を入れ替え"
              className="absolute right-0 top-10 rounded-full"
              onClick={() => {
                setFrom(to)
                setTo(from)
              }}
            >
              <ArrowDownUp />
            </Button>
          </div>

          <Separator />

          <FieldGroup>
            <Field>
              <FieldLabel className="flex items-center gap-1.5">
                <Car className="text-primary" /> 車種
              </FieldLabel>
              <ToggleGroup
                value={[vehicle]}
                onValueChange={(v: string[]) => v[0] && setVehicle(v[0])}
                className="flex flex-wrap"
                aria-label="車種"
              >
                {VEHICLES.map((v) => (
                  <ToggleGroupItem key={v.value} value={v.value} variant="outline">
                    {v.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="departure" className="flex items-center gap-1.5">
                  <Clock className="text-primary" /> 出発日時
                </FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="departure"
                    type="datetime-local"
                    value={departure}
                    onChange={(e) => setDeparture(e.target.value)}
                    className="h-11 min-w-0 flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 shrink-0"
                    onClick={() => setDeparture(localInputValue(new Date()))}
                  >
                    現在時刻
                  </Button>
                </div>
              </Field>
              <Field>
                <FieldLabel htmlFor="people" className="flex items-center gap-1.5">
                  <Users className="text-primary" /> 人数（割り勘）
                </FieldLabel>
                <Input
                  id="people"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99}
                  value={people}
                  onChange={(e) => setPeople(e.target.value)}
                  className="h-11"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="economy" className="flex items-center gap-1.5">
                  <Fuel className="text-primary" /> 燃費（km/L）
                </FieldLabel>
                <Input
                  id="economy"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min={1}
                  value={fuelEconomy}
                  onChange={(e) => setFuelEconomy(e.target.value)}
                  className="h-11"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="fuel-price">ガソリン価格（円/L）</FieldLabel>
                <Input
                  id="fuel-price"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={fuelPrice}
                  onChange={(e) => setFuelPrice(e.target.value)}
                  className="h-11"
                />
              </Field>
            </div>
          </FieldGroup>

          <Button
            type="button"
            size="lg"
            className="h-13 w-full text-base font-bold"
            disabled={!ready || loading}
            onClick={() => run()}
          >
            {loading ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Search data-icon="inline-start" />}
            {loading ? "計算中…" : "料金を計算する"}
          </Button>
          {!ready && (
            <p className="text-center text-xs text-muted-foreground">
              出発地と到着地を選ぶと計算できます
            </p>
          )}
        </CardContent>
      </Card>

      {/* 人気区間・履歴 */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">人気の区間</span>
          {PRESETS.map((p) => (
            <Button
              key={p.label}
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => {
                setFrom({ node: p.from })
                setTo({ node: p.to })
                setShowVia(false)
                setVia(null)
                run({ node: p.from }, null, { node: p.to })
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
        {history.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-sm font-bold">
              <History className="text-primary" /> 履歴
            </span>
            {history.map((h) => (
              <Button
                key={`${h.from.node_id}-${h.via?.node_id ?? ""}-${h.to.node_id}`}
                type="button"
                variant="secondary"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setFrom({ node: h.from })
                  setTo({ node: h.to })
                  setVia(h.via ? { node: h.via } : null)
                  setShowVia(!!h.via)
                  run({ node: h.from }, h.via ? { node: h.via } : null, { node: h.to })
                }}
              >
                {h.from.name} → {h.via ? `${h.via.name} → ` : ""}
                {h.to.name}
              </Button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>計算できませんでした</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading && (
        <Card aria-hidden>
          <CardContent className="flex flex-col gap-3 pt-5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-16 w-full" />
          </CardContent>
        </Card>
      )}

      {/* 結果 */}
      {result && !loading && (
        <div ref={resultRef} className="scroll-mt-4">
          <Card className="overflow-hidden shadow-lg shadow-primary/5">
            <CardHeader className="gap-3 border-b bg-primary/[0.04]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-lg">計算結果</CardTitle>
                  <CardDescription>
                    {departure.replace("T", " ")} 出発 ・{" "}
                    {VEHICLES.find((v) => v.value === vehicle)?.label}
                  </CardDescription>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={share}>
                  <Share2 data-icon="inline-start" /> シェア
                </Button>
              </div>
              <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
                <TabsList className="grid h-auto w-full grid-cols-3">
                  {[
                    { value: "etc", label: "ETC", amount: result.applied.etc },
                    { value: "etc2", label: "ETC2.0", amount: result.applied.etc },
                    { value: "normal", label: "通常", amount: result.fares.normal },
                  ].map((t) => (
                    <TabsTrigger key={t.value} value={t.value} className="flex-col gap-0 py-2">
                      <span className="text-xs font-bold">{t.label}</span>
                      <span className="text-base font-extrabold tabular-nums">{yen(t.amount)}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              {tab !== "normal" && (
                <Badge className="w-fit">{BASIS_LABEL[result.applied.basis] ?? "ETC料金"}</Badge>
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-4 pt-5">
              {/* From/To */}
              <div className="rounded-xl border p-4">
                <div className="flex items-center gap-3">
                  <span className="size-3 shrink-0 rounded-full bg-primary ring-4 ring-primary/10" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">出発</div>
                    <div className="truncate font-bold">{from?.placeName ?? from?.node.name}</div>
                  </div>
                </div>
                {showVia && via && (
                  <div className="flex items-center gap-3 py-1">
                    <span className="ml-1 h-5 border-l-2 border-dotted border-primary/40" />
                    <span className="size-2.5 shrink-0 rounded-full bg-amber-500" />
                    <div className="min-w-0">
                      <div className="text-xs text-muted-foreground">経由</div>
                      <div className="truncate font-bold">{via.placeName ?? via.node.name}</div>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-3 pt-1">
                  <span className="size-3 shrink-0 rounded-full bg-rose-500 ring-4 ring-rose-500/10" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">到着</div>
                    <div className="truncate font-bold">{to?.placeName ?? to?.node.name}</div>
                  </div>
                </div>
              </div>

              {/* 紺バー */}
              <div className="flex items-center justify-between rounded-xl bg-[oklch(0.24_0.06_260)] px-4 py-3 text-white">
                <span className="flex items-center gap-2 text-sm">
                  <Clock /> 約{minutes != null ? `${Math.floor(minutes / 60)}時間${minutes % 60 ? `${minutes % 60}分` : ""}` : "—"}
                </span>
                <span className="font-bold tabular-nums">{kmText(result.distance_km)}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border-2 border-primary/20 bg-primary/[0.04] p-4">
                  <div className="text-xs font-bold text-muted-foreground">合計金額</div>
                  <div className="mt-1 text-3xl font-extrabold tabular-nums text-primary">
                    {yen(total)}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    高速料金＋ガソリン代
                  </div>
                </div>
                <div className="rounded-xl border p-4">
                  <div className="text-xs font-bold text-muted-foreground">
                    一人あたり（{peopleCount}人）
                  </div>
                  <div className="mt-1 text-3xl font-extrabold tabular-nums">{yen(perPerson)}</div>
                  <div className="mt-1 text-xs text-muted-foreground">割り勘の目安（切り上げ）</div>
                </div>
              </div>

              <div className="rounded-xl border">
                <div className="border-b px-4 py-3 font-bold">内訳</div>
                <dl className="flex flex-col gap-2 px-4 py-3 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      高速料金（{tab === "normal" ? "通常" : tab === "etc2" ? "ETC2.0" : "ETC"}）
                    </dt>
                    <dd className="font-bold tabular-nums">{yen(toll)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      ガソリン代（{kmText(result.distance_km)} ÷ {fuelEconomy}km/L × {fuelPrice}円/L）
                    </dt>
                    <dd className="font-bold tabular-nums">{yen(gasoline)}</dd>
                  </div>
                  <Separator />
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">通常料金</dt>
                    <dd className="tabular-nums">{yen(result.fares.normal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">ETC料金（割引前）</dt>
                    <dd className="tabular-nums">{yen(result.fares.etc)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">深夜割引料金</dt>
                    <dd className="tabular-nums">{yen(result.fares.midnight)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">休日割引料金</dt>
                    <dd className="tabular-nums">{yen(result.fares.holiday)}</dd>
                  </div>
                </dl>
              </div>

              {result.breakdown.length > 0 && (
                <details className="rounded-xl border">
                  <summary className="cursor-pointer px-4 py-3 font-bold">
                    道路別の内訳・通過IC
                  </summary>
                  <div className="flex flex-col gap-3 border-t px-4 py-3 text-sm">
                    {result.breakdown.map((r) => (
                      <div key={r.route_id} className="flex justify-between gap-3">
                        <span>{r.route_name}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {r.km.toFixed(1)} km
                        </span>
                      </div>
                    ))}
                    <Separator />
                    <p className="leading-relaxed text-muted-foreground">
                      {result.passed.map((p) => p.name).join(" → ")}
                    </p>
                  </div>
                </details>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">
                ※料金は目安です。実際の料金は道路事業者の公式情報をご確認ください。所要時間は距離からの概算です。
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
