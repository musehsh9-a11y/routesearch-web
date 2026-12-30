"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  ArrowRight,
  Bike,
  CalendarDays,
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  COURSES,
  DATA_CHECKED_AT,
  HOLIDAY_EXCLUDED_SOURCE_URL,
  addDays,
  courseAvailable,
  dateLabel,
  isWeekendOrHoliday,
  planLeg,
  teiritsuEligibleDay,
  touringTotal,
  type FareLeg,
  type LegPlan,
  type TouringResult,
} from "@/lib/bike"

// ローカル開発時は本番の公開APIを使う（/api/* はWorker側のルートのため）
function apiBase() {
  if (typeof window === "undefined") return ""
  return ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? "https://kosoku-ryokin.com"
    : ""
}

type NodeItem = {
  node_id: string
  name: string
  route_name: string
  kind: string
  lat: number | null
  lon: number | null
}
type Selected = {
  node: NodeItem
  placeName?: string
  candidates?: { node: NodeItem; distanceKm: number }[]
}
type GeoPlace = { name: string; display: string; lat: number; lon: number }

const yen = (v: number | null | undefined) =>
  v == null ? "—" : `${v.toLocaleString("ja-JP")}円`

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
          route_name,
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
async function nearestIcs(place: GeoPlace) {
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

let lastGeocodeAt = 0

// ---------- 地名ピッカー ----------
function PlacePicker({
  label,
  value,
  onChange,
  placeholder,
  onRemove,
}: {
  label: string
  value: Selected | null
  onChange: (p: Selected | null) => void
  placeholder: string
  onRemove?: () => void
}) {
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NodeItem[]>([])
  const [places, setPlaces] = useState<GeoPlace[]>([])
  const [loading, setLoading] = useState(false)
  const [showCandidates, setShowCandidates] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const placeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seq = useRef(0)
  const placeSeq = useRef(0)

  const search = useCallback((q: string) => {
    if (timer.current) clearTimeout(timer.current)
    if (placeTimer.current) clearTimeout(placeTimer.current)
    if (!q.trim()) {
      setItems([])
      setPlaces([])
      setLoading(false)
      return
    }
    setLoading(true)
    timer.current = setTimeout(async () => {
      const my = ++seq.current
      try {
        const res = await fetch(
          `${apiBase()}/api/nodes?q=${encodeURIComponent(q.trim())}`,
        )
        const data = (await res.json()) as {
          nodes?: (NodeItem & { route?: string })[]
        }
        if (my !== seq.current) return
        const seen = new Set<string>()
        setItems(
          (data.nodes ?? [])
            .filter((n) => {
              if (!["ic", "smart_ic", "sic"].includes(n.kind)) return false
              const key = `${n.name}|${n.route_name}`
              if (seen.has(key)) return false
              seen.add(key)
              return true
            })
            .slice(0, 8),
        )
      } catch {
        if (my === seq.current) setItems([])
      }
    }, 200)
    if (q.trim().length >= 2) {
      placeTimer.current = setTimeout(async () => {
        const my = ++placeSeq.current
        const wait = lastGeocodeAt + 1100 - Date.now()
        if (wait > 0) await new Promise((r) => setTimeout(r, wait))
        if (my !== placeSeq.current) return
        lastGeocodeAt = Date.now()
        try {
          const res = await fetch(
            `${apiBase()}/api/geocode?q=${encodeURIComponent(q.trim())}`,
          )
          const data = (await res.json()) as { places?: GeoPlace[] }
          if (my !== placeSeq.current) return
          setPlaces(data.places ?? [])
        } catch {
          if (my === placeSeq.current) setPlaces([])
        } finally {
          if (my === placeSeq.current) setLoading(false)
        }
      }, 1100)
    } else {
      setPlaces([])
      setLoading(false)
    }
  }, [])

  async function pickPlace(place: GeoPlace) {
    setLoading(true)
    try {
      const candidates = await nearestIcs(place)
      if (!candidates[0]) return
      onChange({ node: candidates[0].node, placeName: place.name, candidates })
      setOpen(false)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative">
      <div className="grid gap-1.5 sm:grid-cols-[112px_1fr] sm:items-start sm:gap-3">
        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-700 sm:pt-3">
          <span className="inline-block h-4 w-1 shrink-0 rounded bg-primary" aria-hidden />
          {label}
          {onRemove && (
            <button
              type="button"
              aria-label={`${label}を削除`}
              onClick={onRemove}
              className="ml-1 flex size-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
        <div className="min-w-0">
          {value ? (
            <div className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-bold leading-snug text-slate-900">
                    {value.placeName ?? value.node.name}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {value.placeName
                      ? `最寄りIC：${value.node.name}（${value.node.route_name}）`
                      : `${value.node.route_name}`}
                  </div>
                </div>
                {value.candidates && value.candidates.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0 bg-white text-slate-600"
                    onClick={() => setShowCandidates((v) => !v)}
                  >
                    ICを変更
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${label}をクリア`}
                  className="shrink-0 bg-white text-slate-600"
                  onClick={() => {
                    onChange(null)
                    setText("")
                    setShowCandidates(false)
                  }}
                >
                  <X className="size-4" />
                  変更
                </Button>
              </div>
              {showCandidates && value.candidates && (
                <ul className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
                  {value.candidates.map((c) => (
                    <li key={c.node.node_id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 py-2 text-left text-sm hover:bg-white"
                        onClick={() => {
                          onChange({ ...value, node: c.node })
                          setShowCandidates(false)
                        }}
                      >
                        <MapPin className="size-4 shrink-0 text-primary" />
                        <span className="font-bold text-slate-800">{c.node.name}</span>
                        <span className="truncate text-xs text-slate-500">
                          {c.node.route_name}・直線{c.distanceKm.toFixed(1)}km
                        </span>
                        {c.node.node_id === value.node.node_id && (
                          <Badge variant="secondary" className="ml-auto shrink-0">
                            選択中
                          </Badge>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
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
              onBlur={() => setTimeout(() => setOpen(false), 200)}
            />
          )}
        </div>
      </div>
      {open && !value && text.trim() && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg sm:left-[124px]">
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
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-blue-50/60"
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
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-blue-50/60"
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
            {!loading && items.length === 0 && places.length === 0 && (
              <div className="px-4 py-3 text-sm text-slate-500">
                見つかりませんでした。地名やIC名でお試しください。
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- 料金API ----------
type FareApiResponse = {
  distance_km: number | null
  toll: {
    normal: number | null
    etc: number | null
    holiday: number | null
    applied: number | null
  }
  breakdown?: { route_name: string; km: number | null; fare_share: number }[]
  passed?: { node_id: string; name: string; lat?: number; lon?: number }[]
  error?: string
}

const fareCache = new Map<string, Promise<FareLeg>>()
function fetchFareLeg(
  fromId: string,
  fromName: string,
  toId: string,
  toName: string,
  date: string,
): Promise<FareLeg> {
  const key = `${fromId}|${toId}|${date}`
  const cached = fareCache.get(key)
  if (cached) return cached
  const promise = (async (): Promise<FareLeg> => {
    const q = new URLSearchParams({
      from: fromId,
      to: toId,
      vehicle: "軽自動車",
      departure: `${date} 10:00`,
      details: "full",
    })
    const res = await fetch(`${apiBase()}/api/fare?${q.toString()}`)
    const data = (await res.json()) as FareApiResponse
    if (!res.ok) {
      throw new Error(
        `${fromName}→${toName}の料金データが見つかりませんでした（料金API ${res.status}。半ICの方向制限などで経路が引けない可能性があります）。ICを変更してお試しください。`,
      )
    }
    return {
      fromId,
      fromName,
      toId,
      toName,
      date,
      distanceKm: data.distance_km,
      etc: data.toll.etc,
      applied: data.toll.applied,
      breakdown: data.breakdown ?? [],
      passed: data.passed ?? [],
    }
  })()
  fareCache.set(key, promise)
  promise.catch(() => fareCache.delete(key))
  return promise
}

// ---------- 結果 ----------
type PatternResult = {
  key: string
  title: string
  total: number
  reason: string
  details: string[]
  applyUrl?: string
  applyLabel?: string
}

const EXAMPLES = [
  {
    label: "例1：東京→諏訪 1泊2日",
    start: "2026-05-16",
    days: 2,
    stops: [
      { placeName: "東京", node: { node_id: "TOMEI-01", name: "東京", route_name: "東名高速道路", kind: "ic", lat: null, lon: null } },
      { placeName: "諏訪（ビーナスライン）", node: { node_id: "CHUO_NISHINOMIYA-10", name: "諏訪", route_name: "中央道", kind: "ic", lat: null, lon: null } },
    ] as Selected[],
  },
  {
    label: "例2：東京→名古屋 日帰り",
    start: "2026-05-16",
    days: 1,
    stops: [
      { placeName: "東京", node: { node_id: "TOMEI-01", name: "東京", route_name: "東名高速道路", kind: "ic", lat: null, lon: null } },
      { placeName: "名古屋", node: { node_id: "TOMEI-30", name: "名古屋", route_name: "東名高速道路", kind: "ic", lat: null, lon: null } },
    ] as Selected[],
  },
]

export default function BikePlanner() {
  const searchParams = useSearchParams()
  const initialExample = EXAMPLES[Number(searchParams.get("example")) - 1]
  // 確認用: ?example=2&start=2026-05-02&autorun=1 のように日程・ICを上書きできる
  const paramStop = (prefix: string): Selected | null => {
    const nodeId = searchParams.get(prefix)
    if (!nodeId) return null
    return {
      placeName: searchParams.get(`${prefix}Place`) ?? undefined,
      node: {
        node_id: nodeId,
        name: searchParams.get(`${prefix}Name`) ?? nodeId,
        route_name: searchParams.get(`${prefix}Route`) ?? "",
        kind: "ic",
        lat: null,
        lon: null,
      },
    }
  }
  const paramStops = [paramStop("from"), paramStop("to")]
  const initialStops: (Selected | null)[] =
    paramStops[0] && paramStops[1]
      ? paramStops
      : (initialExample?.stops ?? [null, null])
  const initialStart =
    searchParams.get("start") ?? initialExample?.start ?? "2026-05-16"
  const initialDays = Number(searchParams.get("days")) || initialExample?.days || 2
  const [start, setStart] = useState(initialStart)
  const [days, setDays] = useState(initialDays)
  const [stops, setStops] = useState<(Selected | null)[]>(initialStops)
  const [roundTrip, setRoundTrip] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [legs, setLegs] = useState<LegPlan[] | null>(null)
  const [patterns, setPatterns] = useState<PatternResult[] | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  /** 計算に使ったIC（地名から自動決定したものを含む）のスナップショット */
  const [resultPoints, setResultPoints] = useState<Selected[] | null>(null)
  /** 料金が引けず候補から外したツーリングプランのコースと理由 */
  const [excludedCourses, setExcludedCourses] = useState<
    { name: string; reason: string }[]
  >([])

  const ready = stops.length >= 2 && stops.every((s) => s != null) && !!start

  const calculate = useCallback(
    async (inputStops: (Selected | null)[], inputStart: string, inputDays: number, inputRoundTrip: boolean) => {
      const selected = inputStops.filter((s): s is Selected => s != null)
      if (selected.length < 2 || !inputStart) return
      setLoading(true)
      setError(null)
      try {
        const points = inputRoundTrip ? [...selected, selected[0]] : selected
        const legPlans: LegPlan[] = []
        for (let i = 0; i < points.length - 1; i++) {
          const isReturn = inputRoundTrip && i === points.length - 2
          const date = isReturn ? addDays(inputStart, inputDays - 1) : inputStart
          const leg = await fetchFareLeg(
            points[i].node.node_id,
            points[i].node.name,
            points[i + 1].node.node_id,
            points[i + 1].node.name,
            date,
          )
          legPlans.push(planLeg(leg))
        }
        if (legPlans.some((l) => l.holidayFare == null)) {
          throw new Error("一部の区間の料金を取得できませんでした。")
        }
        const holidayTotal = legPlans.reduce((s, l) => s + (l.holidayFare ?? 0), 0)
        const teiritsuTotal = legPlans.reduce((s, l) => s + (l.teiritsuFare ?? 0), 0)
        const teiritsuAppliedCount = legPlans.filter((l) => l.teiritsuApplied).length

        const touringResults: TouringResult[] = []
        const excluded: { name: string; reason: string }[] = []
        for (const course of COURSES) {
          if (!courseAvailable(course, inputStart, inputDays)) continue
          try {
            const outcome = await touringTotal(course, legPlans, fetchFareLeg)
            if (outcome.result) {
              touringResults.push(outcome.result)
            } else if (!outcome.silent) {
              excluded.push({ name: course.name, reason: outcome.reason })
            }
          } catch (e) {
            excluded.push({
              name: course.name,
              reason: e instanceof Error ? e.message : "料金を取得できませんでした",
            })
          }
        }
        touringResults.sort((a, b) => a.total - b.total)

        const resultPatterns: PatternResult[] = []
        for (const t of touringResults.slice(0, 2)) {
          resultPatterns.push({
            key: `touring-${t.course.id}`,
            title: `ツーリングプラン ${t.course.name}（${t.course.days}日間）`,
            total: t.total,
            reason:
              t.outsideFare === 0
                ? `全区間が対象エリア内。定額${yen(t.course.price)}だけ`
                : `定額${yen(t.course.price)}＋エリア外${yen(t.outsideFare)}`,
            details: [
              `プラン料金 ${yen(t.course.price)}（${t.course.operator}で事前申込）`,
              ...t.outsideLegs.map((o) => `${o.label} ${yen(o.fare)}（${o.note}）`),
              ...(t.inapplicableLegs > 0
                ? [`入口・出口ともエリア外の走行が${t.inapplicableLegs}件あり、その分はプラン不適用`]
                : []),
              ...(t.hasBoundarySplit
                ? ["境界区間は概算です。申込前に公式サイトで最終確認してください"]
                : []),
            ],
            applyUrl: t.course.applyUrl,
            applyLabel: `${t.course.operator}で申し込む`,
          })
        }
        resultPatterns.push({
          key: "teiritsu",
          title: "二輪車定率割引（37.5%引き）",
          total: teiritsuTotal,
          reason:
            teiritsuAppliedCount > 0
              ? `${teiritsuAppliedCount}走行に37.5%引きが適用（事前申込が必要）`
              : "対象になる走行がないため休日割引・通常と同額",
          details: legPlans.map(
            (l) =>
              `${l.leg.fromName}→${l.leg.toName} ${yen(l.teiritsuFare)}（${l.teiritsuReason}）`,
          ),
          applyUrl: "https://hayatabi.c-nexco.co.jp/page/?id=264",
          applyLabel: "速旅で申し込む",
        })
        const excludedLegCount = legPlans.filter(
          (l) => l.holidayExcludedLabel,
        ).length
        resultPatterns.push({
          key: "holiday",
          title: "休日割引・通常（申込なし）",
          total: holidayTotal,
          reason:
            excludedLegCount > 0
              ? `${excludedLegCount}走行は休日割引の適用除外日のため割引なし（通常料金）で計算`
              : legPlans.some((l) => isWeekendOrHoliday(l.leg.date))
                ? "土日祝の地方部区間は休日割引30%を適用済み"
                : "平日のためETC通常料金",
          details: legPlans.map(
            (l) =>
              `${l.leg.fromName}→${l.leg.toName} ${yen(l.holidayFare)}` +
              (l.holidayExcludedLabel
                ? `（${dateLabel(l.leg.date)}は適用除外日・${l.holidayExcludedLabel}のため通常料金）`
                : ""),
          ),
        })
        resultPatterns.sort((a, b) => a.total - b.total)

        const warns: string[] = []
        if (inputStart < "2026-04-01" || addDays(inputStart, inputDays - 1) > "2026-11-30") {
          warns.push("2026年版ツーリングプランの実施期間（4/1〜11/30、北海道は10/31まで）の外の日程です。")
        }
        if (!legPlans.some((l) => teiritsuEligibleDay(l.leg.date))) {
          warns.push("二輪車定率割引は2026年4/4〜11/29の土日祝のみ対象です。")
        }
        if (touringResults.length === 0) {
          warns.push("この行程で使えるツーリングプランのコースがありませんでした（入口・出口のどちらかがエリア内ICの走行が必要です）。")
        }
        setLegs(legPlans)
        setPatterns(resultPatterns)
        setWarnings(warns)
        setResultPoints(points)
        setExcludedCourses(excluded)
      } catch (e) {
        setLegs(null)
        setPatterns(null)
        setResultPoints(null)
        setExcludedCourses([])
        setError(e instanceof Error ? e.message : "計算に失敗しました。")
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  // ?example=1&autorun=1 で例を入れて自動計算（確認用。start/days/from/to で上書き可）
  const autorunDone = useRef(false)
  useEffect(() => {
    if (autorunDone.current) return
    if (searchParams.get("autorun") !== "1") return
    if (!initialStops.every((s) => s != null)) return
    autorunDone.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void calculate(initialStops, initialStart, initialDays, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex flex-col gap-6">
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-[0_1px_4px_rgba(15,42,82,0.08)]">
        <h1 className="flex items-center gap-2 bg-[#0f2a52] px-4 py-3 text-base font-extrabold text-white">
          <Bike className="size-5" />
          バイク高速割引プランナー
        </h1>
        <div className="flex flex-col gap-5 px-4 py-5 sm:px-6">
          <p className="text-sm leading-relaxed text-slate-600">
            日程と行き先を入れると、ツーリングプラン（定額乗り放題）・二輪車定率割引（37.5%引き）・休日割引の
            どれが一番安いかを、行程全体で比べます。料金は軽自動車等区分で計算します。
          </p>

          <section aria-label="日程" className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="bike-start" className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-700">
                <CalendarDays className="size-4 text-primary" />
                出発日
              </label>
              <Input
                id="bike-start"
                type="date"
                value={start}
                min="2026-04-01"
                max="2026-11-30"
                onChange={(e) => setStart(e.target.value)}
                className="h-11 rounded-md border-slate-300 bg-white tabular-nums shadow-none"
              />
              <p className="mt-1 text-xs text-slate-500">
                2026年版データ（実施期間 4/1〜11/30）
              </p>
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-bold text-slate-700">日数</span>
              <ToggleGroup
                value={[String(days)]}
                onValueChange={(v: string[]) => {
                  if (v[0]) setDays(Number(v[0]))
                }}
                spacing={0}
                className="grid w-full grid-cols-3 overflow-hidden rounded-md border border-slate-300"
                aria-label="日数"
              >
                {[
                  { v: "1", label: "日帰り" },
                  { v: "2", label: "1泊2日" },
                  { v: "3", label: "2泊3日" },
                ].map((o) => (
                  <ToggleGroupItem
                    key={o.v}
                    value={o.v}
                    className="h-11 rounded-none border-r border-slate-200 bg-white px-0 text-sm font-medium text-slate-600 last:border-r-0 hover:bg-slate-50 data-[pressed]:bg-[#0f2a52]! data-[pressed]:font-bold data-[pressed]:text-white!"
                  >
                    {o.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </section>

          <hr className="border-slate-200" />

          <section aria-label="行程" className="flex flex-col gap-4">
            {stops.map((stop, i) => (
              <PlacePicker
                key={i}
                label={i === 0 ? "出発地" : i === 1 ? "行き先" : `寄るところ${i - 1}`}
                value={stop}
                placeholder="地名・施設名・IC名を入力"
                onChange={(p) =>
                  setStops((prev) => prev.map((s, j) => (j === i ? p : s)))
                }
                onRemove={
                  i >= 2
                    ? () => setStops((prev) => prev.filter((_, j) => j !== i))
                    : undefined
                }
              />
            ))}
            <div className="flex flex-wrap items-center gap-4 sm:pl-[124px]">
              <button
                type="button"
                className="flex items-center gap-1 text-sm font-bold text-primary hover:underline"
                onClick={() => setStops((prev) => [...prev, null])}
              >
                <Plus className="size-4" />
                寄るところを追加
              </button>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={roundTrip}
                  onChange={(e) => setRoundTrip(e.target.checked)}
                  className="size-4 accent-[#0f2a52]"
                />
                出発地に戻る（往復）
              </label>
            </div>
            <p className="text-xs leading-relaxed text-slate-500 sm:pl-[124px]">
              地名を選ぶと最寄りICを自動で決めます。ICは「ICを変更」から直せます。
              途中の寄り道は出発日、帰りは最終日の走行として計算します。
            </p>
          </section>

          <div>
            <Button
              type="button"
              className="h-12 w-full rounded-md text-base font-extrabold shadow-none sm:mx-auto sm:flex sm:max-w-md"
              disabled={!ready || loading}
              onClick={() => void calculate(stops, start, days, roundTrip)}
            >
              {loading ? (
                <Loader2 className="animate-spin" data-icon="inline-start" />
              ) : (
                <Search data-icon="inline-start" />
              )}
              割引を比べる
            </Button>
            {!ready && (
              <p className="mt-2 text-center text-xs text-slate-500">
                出発地と行き先を選ぶと比べられます
              </p>
            )}
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  onClick={() => {
                    setStart(ex.start)
                    setDays(ex.days)
                    setStops(ex.stops)
                    setRoundTrip(true)
                  }}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-md bg-white">
          <AlertTitle>計算できませんでした</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {patterns && legs && (
        <section aria-label="比較結果" className="flex flex-col gap-4">
          <h2 className="border-l-4 border-primary pl-2.5 text-lg font-bold leading-snug text-[#0f2a52]">
            比較結果
            <span className="ml-2 text-sm font-medium text-slate-500">
              {dateLabel(start)}から{days}日間・{legs.length}走行
            </span>
          </h2>

          {resultPoints && (
            <p className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-700">
              <span className="mr-2 font-bold text-[#0f2a52]">計算に使ったIC</span>
              {resultPoints.map((p, i) => (
                <span key={i}>
                  {i > 0 && <span className="mx-1 text-slate-400">→</span>}
                  {p.placeName && p.placeName !== p.node.name && (
                    <span className="text-slate-500">{p.placeName}：</span>
                  )}
                  <span className="font-bold text-slate-900">{p.node.name}</span>
                  {p.node.route_name && (
                    <span className="text-xs text-slate-500">
                      （{p.node.route_name}）
                    </span>
                  )}
                </span>
              ))}
            </p>
          )}

          {legs.some((l) => l.holidayExcludedLabel) && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm leading-relaxed text-amber-900">
              {[
                ...new Map(
                  legs
                    .filter((l) => l.holidayExcludedLabel)
                    .map((l) => [
                      l.leg.date,
                      `${dateLabel(l.leg.date)}は休日割引の適用除外日（${l.holidayExcludedLabel}）のため、休日割引は適用せず通常料金で計算しています。`,
                    ]),
                ).values(),
              ].map((w) => (
                <p key={w}>{w}</p>
              ))}
              <p className="mt-1 text-xs">
                出典：
                <a
                  href={HOLIDAY_EXCLUDED_SOURCE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold underline"
                >
                  2026年度における休日割引適用日のお知らせ（NEXCO東日本・中日本・西日本ほか）
                </a>
              </p>
            </div>
          )}

          {excludedCourses.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm leading-relaxed text-amber-900">
              <p className="font-bold">
                次のツーリングプランは料金が引けず候補から外しました
              </p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {excludedCourses.map((c) => (
                  <li key={c.name}>
                    {c.name}：{c.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {warnings.map((w) => (
            <p key={w} className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              {w}
            </p>
          ))}

          <ol className="flex flex-col gap-3">
            {patterns.map((p, i) => (
              <li
                key={p.key}
                className={`rounded-md border bg-white px-4 py-4 ${
                  i === 0
                    ? "border-[#0f2a52] shadow-[0_1px_4px_rgba(15,42,82,0.12)]"
                    : "border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span
                    className={`flex size-7 shrink-0 translate-y-1 items-center justify-center rounded-full text-[13px] font-bold ${
                      i === 0 ? "bg-[#0f2a52] text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <h3 className="min-w-0 flex-1 text-[15px] font-bold text-slate-800">
                    {p.title}
                    {i === 0 && (
                      <Badge className="ml-2 bg-[#0f2a52] text-white">最安</Badge>
                    )}
                  </h3>
                  <span className="text-2xl font-extrabold tabular-nums text-[#0f2a52]">
                    {yen(p.total)}
                  </span>
                </div>
                <p className="mt-1.5 pl-10 text-sm text-slate-600">
                  {p.reason}
                  {i > 0 && (
                    <span className="ml-2 font-bold tabular-nums text-slate-500">
                      最安より +{yen(p.total - patterns[0].total)}
                    </span>
                  )}
                </p>
                <ul className="mt-2 flex flex-col gap-0.5 pl-10 text-[13px] leading-relaxed text-slate-500">
                  {p.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                {p.applyUrl && (
                  <p className="mt-2 pl-10">
                    <a
                      href={p.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline"
                    >
                      {p.applyLabel}
                      <ArrowRight className="size-4" />
                    </a>
                  </p>
                )}
              </li>
            ))}
          </ol>

          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-bold text-slate-700">走行</th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 text-right font-bold text-slate-700">距離</th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 text-right font-bold text-slate-700">ETC通常</th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 text-right font-bold text-slate-700">休日割引・通常</th>
                </tr>
              </thead>
              <tbody>
                {legs.map((l, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-b-0">
                    <td className="px-4 py-2.5 font-medium text-slate-800">
                      {l.leg.fromName}→{l.leg.toName}
                      <span className="ml-2 text-xs text-slate-500">{dateLabel(l.leg.date)}</span>
                      {l.holidayExcludedLabel && (
                        <span className="block text-xs font-bold text-amber-700">
                          適用除外日（{l.holidayExcludedLabel}）のため通常料金
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {l.leg.distanceKm == null ? "—" : `${l.leg.distanceKm.toFixed(1)}km`}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{yen(l.leg.etc)}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">{yen(l.holidayFare)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs leading-relaxed text-slate-500">
            2026年版データ（確認日 {DATA_CHECKED_AT}）。ツーリングプランは全22コース、二輪車定率割引は
            2026年4/4〜11/29の土日祝に1走行80km超で37.5%引きです。どちらも事前申込が必要です。
            表示は目安で、エリア境界の分割や対象外道路の扱いは近似を含みます。
            最終確認は公式申込先（ドラ割・速旅・みち旅）でお願いします。
          </p>
        </section>
      )}
    </div>
  )
}
