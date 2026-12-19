// 静的アセット配信 + RouteSearch本番APIへのプロキシ。
// APIはCORSヘッダを返さないため、ブラウザからは同一オリジンの /api/* を叩く。
const API_ORIGIN = "https://routesearch-gateway.musehsh9.workers.dev"

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname.startsWith("/api/")) {
      const target = new URL(API_ORIGIN)
      target.pathname = "/v1/" + url.pathname.slice("/api/".length)
      target.search = url.search
      const upstream = await fetch(target.toString(), {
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
