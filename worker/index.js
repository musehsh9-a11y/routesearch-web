// 静的アセット配信 + RouteSearch本番APIへのプロキシ + 地名検索（Nominatim）。
// APIはCORSヘッダを返さないため、ブラウザからは同一オリジンの /api/* を叩く。
// 同一アカウントのworkers.dev同士のfetchは1042になるためService Binding経由で呼ぶ。
const API_ORIGIN = "https://routesearch-gateway.musehsh9.workers.dev"

// Nominatim利用ポリシー: 1秒1リクエストまで。isolate内で直列化し、結果はキャッシュする。
let lastGeocodeAt = 0

async function geocode(url) {
  const q = (url.searchParams.get("q") ?? "").trim()
  if (q.length < 2) return Response.json({ places: [] })

  const cache = caches.default
  const cacheKey = new Request(
    `https://cache.routesearch-web/geocode?q=${encodeURIComponent(q)}`,
  )
  const hit = await cache.match(cacheKey)
  if (hit) return hit

  const wait = lastGeocodeAt + 1100 - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  lastGeocodeAt = Date.now()

  const target = new URL("https://nominatim.openstreetmap.org/search")
  target.searchParams.set("q", q)
  target.searchParams.set("format", "jsonv2")
  target.searchParams.set("limit", "5")
  target.searchParams.set("countrycodes", "jp")
  target.searchParams.set("accept-language", "ja")
  const upstream = await fetch(target.toString(), {
    headers: {
      accept: "application/json",
      "user-agent":
        "routesearch-web/1.0 (https://kosoku-ryokin.com)",
    },
  })
  if (!upstream.ok) {
    return Response.json({ places: [] }, { status: 502 })
  }
  const rows = await upstream.json()
  const places = rows.map((r) => ({
    name: r.name || String(r.display_name ?? "").split(",")[0],
    display: r.display_name ?? "",
    lat: Number(r.lat),
    lon: Number(r.lon),
  }))
  const response = Response.json(
    { places },
    { headers: { "cache-control": "public, max-age=2592000" } },
  )
  await cache.put(cacheKey, response.clone())
  return response
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    // 旧workers.devとwwwは正規ドメインへ301（パス・クエリ維持）
    if (
      url.hostname === "routesearch-web.musehsh9.workers.dev" ||
      url.hostname === "www.kosoku-ryokin.com"
    ) {
      url.protocol = "https:"
      url.hostname = "kosoku-ryokin.com"
      url.port = ""
      return Response.redirect(url.toString(), 301)
    }
    if (url.pathname === "/api/geocode") {
      return geocode(url)
    }
    if (url.pathname.startsWith("/api/")) {
      const target = new URL(API_ORIGIN)
      target.pathname = "/v1/" + url.pathname.slice("/api/".length)
      target.search = url.search
      const upstream = env.GATEWAY
        ? await env.GATEWAY.fetch(target.toString(), {
            method: "GET",
            headers: { accept: "application/json" },
          })
        : await fetch(target.toString(), {
            method: "GET",
            headers: { accept: "application/json" },
          })
      const headers = new Headers(upstream.headers)
      headers.delete("set-cookie")
      return new Response(upstream.body, {
        status: upstream.status,
        headers,
      })
    }
    return env.ASSETS.fetch(request)
  },
}
