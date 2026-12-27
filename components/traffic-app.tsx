"use client"

// 高速道路 通行止め・渋滞マップ（/traffic/）
// 構成はドラとらの地図画面を参考（地図＋一覧、規制アイコン、SA・PA・IC表示）。
// 見た目はメインサイトの本物shadcn/uiコンポーネントを使う。公式アイコン等の流用はなし。
// データ: kosoku-traffic-watch Worker の /api/traffic（5分cron取得分）。
// 路線・IC・SA/PAの静的データ: /traffic-map-data.json（RouteSearchノード＋OSM照合）。

import { useEffect, useRef, useState } from "react"
import { AlertTriangle, LocateFixed, MapPin, RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

const API_URL = "https://kosoku-traffic-watch.musehsh9.workers.dev/api/traffic"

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
type MapData = {
  network: { features: { geometry: { coordinates: [number, number][][] } }[] }
  nodes: [number, number, string][]
  sapa: [number, number, string, string][]
}

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    L?: any
  }
}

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
  other_restriction: "規制",
}

export function TrafficApp() {
  const [data, setData] = useState<TrafficData | null>(null)
  const [error, setError] = useState(false)
  const [tab, setTab] = useState("closures")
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

  useEffect(() => {
    // 初回取得と5分ごとの再取得（外部APIとの同期）
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    const t = setInterval(load, 5 * 60 * 1000)
    return () => clearInterval(t)
  }, [])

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

  // 地図初期化（静的データ取得後）
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [md] = await Promise.all([
          fetch("/traffic-map-data.json").then((r) => r.json()),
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
        map.on("moveend", refreshLabels)
        map.on("dragstart", () => {
          userMovedRef.current = true
        })
        // 開いた時に現在地を取得して周辺にズーム（取れなければ全国表示のまま）
        locateCurrentPosition(false)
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

  // 通行止め・渋滞レイヤーを最新データで描き直す
  function refreshDynamicLayers() {
    const L = window.L
    const map = mapInstance.current
    const data = dataRef.current
    if (!L || !map || !data) return
    // 拡大時（ズーム11以上）は直線が道路から外れて見えるため線を消し、
    // アイコン・マーカーのみで位置を示す
    const showLines = map.getZoom() < 11
    if (map._trafficLayer) map.removeLayer(map._trafficLayer)
    const group = L.layerGroup()
    for (const j of data.jams) {
      if (j.from_point && j.to_point && showLines) {
        L.polyline(
          [
            [j.from_point.lat, j.from_point.lon],
            [j.to_point.lat, j.to_point.lon],
          ],
          { color: "#f97316", weight: 6, opacity: 0.95 }
        )
          .bindPopup(
            `<b>${normRoad(j.road)} 渋滞</b><br>${normIc(j.head_point_name || j.to_ic)}付近 ${j.distance_km ?? ""}km`
          )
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
            `<b>${normRoad(j.road)} 渋滞</b><br>${normIc(j.head_point_name || j.to_ic)}付近 ${j.distance_km ?? ""}km`
          )
          .addTo(group)
      }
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
        if (!isRamp && showLines) {
          L.polyline(
            pts.map((p) => [p.lat, p.lon]),
            { color: "#dc2626", weight: 6, opacity: 0.95 }
          )
            .bindPopup(
              `<b>${normRoad(c.road)} 通行止め</b><br>${sectionText(c)}<br>事象：${c.reason || ""}`
            )
            .addTo(group)
        }
        const mid: [number, number] = [
          (pts[0].lat + pts[1].lat) / 2,
          (pts[0].lon + pts[1].lon) / 2,
        ]
        L.marker(mid, {
          icon: L.divIcon({
            className: "",
            html: '<div style="width:20px;height:20px;border-radius:50%;background:#dc2626;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4);position:relative"><div style="position:absolute;left:2px;right:2px;top:7px;height:4px;background:#fff;border-radius:2px"></div></div>',
            iconSize: [20, 20],
            iconAnchor: [10, 10],
          }),
        })
          .bindPopup(
            `<b>${normRoad(c.road)} 通行止め</b><br>${sectionText(c)}<br>事象：${c.reason || ""}`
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
          .bindPopup(`<b>${normRoad(c.road)} 通行止め</b><br>${sectionText(c)}`)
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

  // IC・SA/PAマーカーとラベル（ズームで出し分け、表示範囲内のみ。
  // ラベルは画面上の矩形が重なるものを間引いて読める状態を保つ）
  function refreshLabels() {
    const L = window.L
    const map = mapInstance.current
    const md = mapDataRef.current
    if (!L || !map || !md) return
    if (map._labelLayer) map.removeLayer(map._labelLayer)
    const zoom = map.getZoom()
    if (zoom < 9) return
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
    const labelIcon = (name: string, color: string) =>
      L.divIcon({
        className: "",
        html: `<div style="display:inline-block;background:#fff;border:1px solid ${color};color:${color};border-radius:4px;padding:0 4px;font-size:11px;font-weight:700;white-space:nowrap;transform:translate(-50%,-160%)">${name}</div>`,
        iconSize: [0, 0],
      })
    let count = 0
    for (const [lon, lat, name] of md.nodes) {
      if (count >= 250) break
      if (lon < b.getWest() || lon > b.getEast() || lat < b.getSouth() || lat > b.getNorth())
        continue
      count++
      L.circleMarker([lat, lon], {
        radius: 4,
        color: "#fff",
        weight: 1.5,
        fillColor: "#2e9e4f",
        fillOpacity: 1,
      }).addTo(group)
      if (zoom >= 10 && tryPlaceLabel(lat, lon, name)) {
        L.marker([lat, lon], { interactive: false, icon: labelIcon(name, "#166534") }).addTo(group)
      }
    }
    if (zoom >= 10) {
      let sapaCount = 0
      for (const [lon, lat, name, type] of md.sapa) {
        if (sapaCount >= 120) break
        if (lon < b.getWest() || lon > b.getEast() || lat < b.getSouth() || lat > b.getNorth())
          continue
        sapaCount++
        const color = type === "SA" ? "#166534" : "#7c3aed"
        L.circleMarker([lat, lon], {
          radius: 6,
          color: "#fff",
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        })
          .bindPopup(`<b>${name}</b>`)
          .addTo(group)
        if (zoom >= 11 && tryPlaceLabel(lat, lon, name)) {
          L.marker([lat, lon], { interactive: false, icon: labelIcon(name, color) }).addTo(group)
        }
      }
    }
    group.addTo(map)
    map._labelLayer = group
  }

  const flyTo = (c: Closure | Jam) => {
    const map = mapInstance.current
    const p = c.from_point || c.to_point
    if (map && p) {
      map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), 10))
      mapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }

  const checkedAt = data?.checked_at
    ? data.checked_at.slice(0, 16).replace("T", " ")
    : null

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-slate-600">
        {data ? (
          <>
            {checkedAt} 時点で、通行止めは{" "}
            <strong className="text-red-600">{data.closures.length}件</strong>、渋滞は{" "}
            <strong className="text-orange-600">{data.jams.length}件</strong> です。
            拡大するとIC・SA・PAが表示されます。出発前に公式の交通情報を確認してください。
          </>
        ) : (
          "最新の交通情報を取得しています…"
        )}
      </p>

      {error && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>交通情報を取得できませんでした</AlertTitle>
          <AlertDescription>
            時間をおいて再読み込みするか、各道路事業者の公式サイトをご確認ください。
          </AlertDescription>
        </Alert>
      )}

      <Card className="overflow-hidden py-0">
        <CardHeader className="flex flex-row flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
          <CardTitle className="text-[15px]">全国の通行止め・渋滞</CardTitle>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span>
              <span className="mr-1 inline-block h-1 w-5 rounded bg-[#2e9e4f] align-middle" />
              通常路線
            </span>
            <span>
              <span className="mr-1 inline-block h-1 w-5 rounded bg-red-600 align-middle" />
              通行止め
            </span>
            <span>
              <span className="mr-1 inline-block h-1 w-5 rounded bg-orange-500 align-middle" />
              渋滞
            </span>
            <span>
              <span className="mr-1 inline-block size-2.5 rounded-sm bg-green-800 align-middle" />
              SA
            </span>
            <span>
              <span className="mr-1 inline-block size-2.5 rounded-sm bg-violet-600 align-middle" />
              PA
            </span>
          </div>
          <div className="ml-auto flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => locateCurrentPosition(true)}
            >
              <LocateFixed className="size-4" />
              現在地
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                mapInstance.current?.fitBounds([
                  [30.8, 129.0],
                  [45.6, 146.2],
                ])
              }}
            >
              <MapPin className="size-4" />
              全国表示
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div ref={mapRef} className="h-[62vh] min-h-[420px] w-full" />
        </CardContent>
      </Card>

      <Card className="overflow-hidden py-0">
        <CardHeader className="flex flex-row flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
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
          <Button variant="ghost" size="sm" className="ml-auto" onClick={load}>
            <RefreshCw className="size-4" />
            更新
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {!data ? (
            <div className="flex flex-col gap-2 p-4">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-3/5" />
            </div>
          ) : tab === "closures" ? (
            <ul className="divide-y divide-slate-100">
              {data.closures.map((c, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => flyTo(c)}
                    className="flex w-full items-baseline gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                  >
                    <Badge variant="destructive" className="shrink-0">
                      通行止め
                    </Badge>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold text-slate-800">
                        {normRoad(c.road)} {sectionText(c)}
                        {c.direction ? `（${c.direction}）` : ""}
                      </span>
                      {c.reason && (
                        <span className="block text-sm text-slate-500">事象：{c.reason}</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
              {data.closures.length === 0 && (
                <li className="px-4 py-6 text-sm text-slate-500">
                  現在、通行止めはありません。
                </li>
              )}
            </ul>
          ) : tab === "jams" ? (
            <ul className="divide-y divide-slate-100">
              {data.jams.map((j, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => flyTo(j)}
                    className="flex w-full items-baseline gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                  >
                    <Badge className="shrink-0 bg-orange-500 text-white hover:bg-orange-500">
                      渋滞
                    </Badge>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold text-slate-800">
                        {normRoad(j.road)} {normIc(j.head_point_name || j.to_ic)}付近
                        {j.direction ? `（${j.direction}）` : ""}
                      </span>
                      <span className="block text-sm text-slate-500">
                        {j.distance_km != null ? `${j.distance_km}km` : ""}
                        {j.reason ? `　事象：${j.reason}` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {data.jams.length === 0 && (
                <li className="px-4 py-6 text-sm text-slate-500">現在、渋滞情報はありません。</li>
              )}
            </ul>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.restrictions.map((c, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => flyTo(c)}
                    className="flex w-full items-baseline gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                  >
                    <Badge variant="secondary" className="shrink-0">
                      {RESTRICTION_LABEL[c.category] || c.info_name || "規制"}
                    </Badge>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold text-slate-800">
                        {normRoad(c.road)} {sectionText(c)}
                        {c.direction ? `（${c.direction}）` : ""}
                      </span>
                      {c.reason && (
                        <span className="block text-sm text-slate-500">事象：{c.reason}</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
              {data.restrictions.length === 0 && (
                <li className="px-4 py-6 text-sm text-slate-500">現在、規制情報はありません。</li>
              )}
            </ul>
          )}
        </CardContent>
      </Card>

      <p className="text-xs leading-relaxed text-slate-500">
        緑の通常路線は全国〜地方表示のみで、拡大時は背景地図の道路表示に切り替わります。赤の通行止め区間・橙の渋滞区間はIC座標を結んだ直線のため、拡大時（ズーム11以上）は線を消してアイコン・マーカーのみで位置を示します。
        通行止め・渋滞・規制の情報はNEXCO各社の公式交通情報（ドラとら／アイハイウェイ）をもとに5分ごとに更新しています（取得：
        {checkedAt || "—"}）。情報は目安です。実際の規制状況は各道路事業者の公式サイトでご確認ください。
        現在地はブラウザ内だけで使い、サーバーへ送信・保存しません。
        IC座標：RouteSearchノードデータ。SA・PA座標：OpenStreetMapとの名称照合（909件表示）。
        背景地図：© OpenStreetMap contributors。
      </p>
    </div>
  )
}
