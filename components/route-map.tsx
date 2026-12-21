"use client"

// 経路マップ（OpenStreetMap + Leaflet）。開いた時だけライブラリ・タイル・
// IC座標を読み込むので、開かない人の表示速度には影響しない。
import { useRef, useState } from "react"
import { ChevronDown } from "lucide-react"

type NodeRow = [string, string, string, string, number, number, string]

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

export function RouteMap({
  passed,
  fromName,
  toName,
}: {
  passed: { node_id?: string; name: string }[]
  fromName: string
  toName: string
}) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const mapRef = useRef<HTMLDivElement>(null)
  const initialized = useRef(false)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapInstance = useRef<any>(null)

  if (passed.length < 2) return null

  async function toggle() {
    const next = !open
    setOpen(next)
    if (!next) return
    if (initialized.current) {
      // 再表示時はサイズを再計算しないと真っ白になる
      requestAnimationFrame(() => mapInstance.current?.invalidateSize())
      return
    }
    initialized.current = true
    try {
      const [, nodesRes] = await Promise.all([
        loadLeaflet(),
        fetch("/ic-nodes.json"),
      ])
      const nodes = (await nodesRes.json()) as NodeRow[]
      const byName = new Map<string, NodeRow[]>()
      const byId = new Map<string, NodeRow>()
      for (const n of nodes) {
        byId.set(n[0], n)
        const list = byName.get(n[1]) ?? []
        list.push(n)
        byName.set(n[1], list)
      }
      const pts: [number, number][] = []
      for (const { node_id, name } of passed) {
        const exact = node_id ? byId.get(node_id) : undefined
        if (exact) {
          const prev = pts[pts.length - 1]
          if (!prev || exact[4] !== prev[0] || exact[5] !== prev[1]) pts.push([exact[4], exact[5]])
          continue
        }
        const cands = byName.get(name)
        if (!cands?.length) continue
        const prev = pts[pts.length - 1]
        const c = prev
          ? cands.reduce((a, b) =>
              (b[4] - prev[0]) ** 2 + (b[5] - prev[1]) ** 2 <
              (a[4] - prev[0]) ** 2 + (a[5] - prev[1]) ** 2
                ? b
                : a,
            )
          : cands[0]
        if (!prev || c[4] !== prev[0] || c[5] !== prev[1]) pts.push([c[4], c[5]])
      }
      if (pts.length < 2 || !mapRef.current || !window.L) {
        setFailed(true)
        return
      }
      const L = window.L
      const map = L.map(mapRef.current, { scrollWheelZoom: false })
      mapInstance.current = map
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map)
      const line = L.polyline(pts, { color: "#2563eb", weight: 5 }).addTo(map)
      const marker = (p: [number, number], label: string) =>
        L.circleMarker(p, {
          radius: 8,
          color: "#fff",
          weight: 3,
          fillColor: "#dc2626",
          fillOpacity: 1,
        })
          .addTo(map)
          .bindTooltip(label, { permanent: true, direction: "right" })
      marker(pts[0], fromName)
      marker(pts[pts.length - 1], toName)
      map.fitBounds(line.getBounds(), { padding: [24, 24] })
    } catch {
      setFailed(true)
    }
  }

  return (
    <section
      aria-label="経路マップ"
      className="overflow-hidden rounded-md border border-slate-200 bg-white"
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-3 text-left font-bold text-slate-800"
      >
        経路マップ
        <ChevronDown
          className={`size-5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {failed && open ? (
        <p className="px-4 pb-4 text-sm text-slate-500">
          地図を読み込めませんでした。
        </p>
      ) : (
        <div
          ref={mapRef}
          className="h-[420px] w-full"
          style={{ display: open ? "block" : "none" }}
        />
      )}
    </section>
  )
}
