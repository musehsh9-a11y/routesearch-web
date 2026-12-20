// 高速料金API MCPサーバー（Streamable HTTP transport、ステートレス）
//
// エンドポイント: POST /mcp（JSON-RPC 2.0）
// Claude（claude.aiカスタムコネクタ）・Claude Code・Cursor等からURL指定で接続できる。
// セッションは持たず、単一POSTで完結する。GET（SSEストリーム）は提供しない（405）。
//
// 認証・課金:
//   Authorization: Bearer <APIキー> がある場合 → 既存 /api/v1 と同じ
//     authenticateApiKey / recordUsage（分間レート制限・月間上限・利用量カウント）を通す。
//   キーがない場合 → 無料お試しとしてIP単位 5回/分（D1の api_rate_limits を流用）。
//     月間カウントはしない。キー発行は https://kosoku-ryokin.com/developers/
import { authenticateApiKey, recordUsage } from "./billing.js"

const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"]
const LATEST_PROTOCOL = SUPPORTED_PROTOCOLS[0]
const KEYLESS_RATE_PER_MINUTE = 5

const TOOLS = [
  {
    name: "get_highway_toll",
    title: "高速料金計算",
    description:
      "日本の高速道路料金を計算します。出発地と目的地を緯度経度（推奨、例 \"35.6812,139.7671\"）" +
      "またはIC名（例 \"東京\"）で指定すると、最寄りICを自動解決して、通常料金・ETC料金・" +
      "深夜割引・休日割引・出発日時に実際に適用されるETC料金（すべて円）、走行距離（km）、" +
      "所要時間の目安（分）、経路の道路名をJSONで返します。" +
      "地名しか分からない場合は緯度経度に変換してから渡してください（地名そのものは受け付けません）。" +
      "同名ICが複数ある場合は候補一覧つきのエラーを返すので、緯度経度かnode_idで指定し直してください。" +
      "対象はNEXCO各社・首都高速・阪神高速・本州四国連絡高速道路など。料金は目安です。",
    inputSchema: {
      type: "object",
      properties: {
        from: {
          type: "string",
          description: "出発地。緯度経度 \"35.6812,139.7671\"（推奨）、IC名 \"東京\"、node_id \"TOMEI-01\" のいずれか",
        },
        to: {
          type: "string",
          description: "目的地。形式は from と同じ。例: 大阪駅は \"34.7025,135.4959\"",
        },
        via: {
          type: "string",
          description: "経由地（任意）。複数はセミコロン区切り。例: \"35.1709,136.8815;34.9560,135.7515\"",
        },
        vehicle: {
          type: "string",
          enum: ["軽自動車", "普通車", "中型車", "大型車", "特大車"],
          description: "車種（任意、既定は普通車）",
        },
        departure: {
          type: "string",
          description: "出発日時（任意）。\"2026-12-20 10:00\" 形式（JST）。省略時は現在時刻。深夜・休日割引の判定に使います",
        },
        details: {
          type: "boolean",
          description: "trueで道路ごとの料金内訳（breakdown）と通過IC一覧（passed）も返します（任意）",
        },
      },
      required: ["from", "to"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "search_interchange",
    title: "IC検索",
    description:
      "高速道路のインターチェンジ（IC）を名前の一部から検索し、候補のnode_id・名称・路線名・緯度経度をJSONで返します。ひらがな・カタカナの読みでも検索できます。" +
      "get_highway_toll にIC名で渡す前の確認や、同名ICの区別に使ってください。",
    inputSchema: {
      type: "object",
      properties: {
        q: {
          type: "string",
          description: "検索文字列（IC名の一部）。例: \"名古屋\"",
        },
      },
      required: ["q"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
]

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers":
    "authorization, content-type, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-session-id",
  "access-control-max-age": "86400",
}

function jsonRpcResponse(body, status = 200) {
  return Response.json(body, { status, headers: CORS_HEADERS })
}

function rpcResult(id, result) {
  return { jsonrpc: "2.0", id, result }
}

function rpcError(id, code, message, data) {
  return { jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } }
}

// キーなしお試しのIP単位レート制限。既存の api_rate_limits（key_idは自由文字列）を流用する。
// D1が無い環境（ローカル等）では制限なしで通す。
async function keylessRateLimited(request, env) {
  if (!env.DB) return false
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown"
  const minuteBucket = Math.floor(Date.now() / 60000)
  const row = await env.DB.prepare(
    `INSERT INTO api_rate_limits (key_id, minute_bucket, count) VALUES (?, ?, 1)
     ON CONFLICT(key_id, minute_bucket) DO UPDATE SET count = count + 1
     RETURNING count`,
  ).bind(`mcp-ip:${ip}`, minuteBucket).first()
  return row.count > KEYLESS_RATE_PER_MINUTE
}

// ツール実行。deps: { friendlyFare(url, env), searchNodes(searchParams, env) } はどちらもResponseを返す。
// 戻り値: { status, body } bodyはツール結果としてテキスト化するJSON。
async function executeTool(name, args, url, env, deps) {
  if (name === "get_highway_toll") {
    const fareUrl = new URL("/api/fare", url.origin)
    for (const key of ["from", "to", "via", "vehicle", "departure"]) {
      const value = args?.[key]
      if (value != null && String(value).trim() !== "") {
        fareUrl.searchParams.set(key, String(value))
      }
    }
    if (args?.details === true) fareUrl.searchParams.set("details", "full")
    const response = await deps.friendlyFare(fareUrl, env)
    return { status: response.status, body: await response.json().catch(() => null) }
  }
  if (name === "search_interchange") {
    const q = String(args?.q ?? "").trim()
    if (!q) {
      return { status: 400, body: { error: { code: "missing_query", message: "q が必要です" } } }
    }
    const response = await deps.searchNodes(new URLSearchParams({ q }), env, url)
    return { status: response.status, body: await response.json().catch(() => null) }
  }
  return null
}

async function handleToolsCall(id, params, request, env, url, deps) {
  const name = params?.name
  if (!TOOLS.some((t) => t.name === name)) {
    return { httpStatus: 200, body: rpcError(id, -32602, `Unknown tool: ${name}`) }
  }

  // 認証・レート制限。キーありは既存プランの上限・カウント、キーなしはIP単位のお試し制限。
  let auth = null
  if (request.headers.get("authorization")) {
    auth = await authenticateApiKey(request, env)
    if (auth.error) {
      const errBody = await auth.error.clone().json().catch(() => null)
      return {
        httpStatus: auth.error.status,
        body: rpcError(id, -32000, errBody?.error?.message ?? "APIキーが無効です", errBody?.error),
      }
    }
  } else if (await keylessRateLimited(request, env)) {
    return {
      httpStatus: 429,
      body: rpcError(
        id,
        -32000,
        `キーなしのお試しは${KEYLESS_RATE_PER_MINUTE}回/分までです。無料APIキー（5,000回/月）を https://kosoku-ryokin.com/developers/ から発行してください`,
        { code: "rate_limited" },
      ),
    }
  }

  const { status, body } = await executeTool(name, params?.arguments ?? {}, url, env, deps)
  // 既存 /api/v1 と同じく、正常応答（200）と区間なし（404）だけ利用量に数える
  if (auth && (status === 200 || status === 404)) {
    await recordUsage(env, auth)
  }
  const isError = status < 200 || status >= 300
  return {
    httpStatus: 200,
    body: rpcResult(id, {
      content: [{ type: "text", text: JSON.stringify(body) }],
      ...(isError ? { isError: true } : {}),
    }),
  }
}

async function handleMessage(message, request, env, url, deps) {
  const isNotification = message == null || typeof message !== "object" || !("id" in message)
  if (isNotification) return null // notifications/initialized 等は応答なし（202）
  const { id, method, params } = message
  switch (method) {
    case "initialize": {
      const requested = params?.protocolVersion
      return {
        httpStatus: 200,
        body: rpcResult(id, {
          protocolVersion: SUPPORTED_PROTOCOLS.includes(requested) ? requested : LATEST_PROTOCOL,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "kosoku-ryokin", title: "高速料金API", version: "1.0.0" },
          instructions:
            "日本の高速道路料金を計算するMCPサーバーです。get_highway_toll に出発地と目的地の緯度経度（推奨）" +
            "またはIC名を渡すと、通常/ETC/深夜/休日料金（円）と距離・経路を返します。" +
            "APIキーなしでもお試し利用できます（5回/分）。継続利用は https://kosoku-ryokin.com/developers/ で無料キーを発行し、" +
            "Authorization: Bearer ヘッダーで渡してください。",
        }),
      }
    }
    case "ping":
      return { httpStatus: 200, body: rpcResult(id, {}) }
    case "tools/list":
      return { httpStatus: 200, body: rpcResult(id, { tools: TOOLS }) }
    case "tools/call":
      return handleToolsCall(id, params, request, env, url, deps)
    default:
      return { httpStatus: 200, body: rpcError(id, -32601, `Method not found: ${method}`) }
  }
}

export async function handleMcp(request, env, url, deps) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }
  if (request.method !== "POST") {
    // ステートレスのためSSEストリーム（GET）とセッション終了（DELETE）は提供しない
    return jsonRpcResponse(
      rpcError(null, -32000, "Method not allowed: POST only"),
      405,
    )
  }
  let payload
  try {
    payload = await request.json()
  } catch {
    return jsonRpcResponse(rpcError(null, -32700, "Parse error"), 400)
  }
  // 旧仕様（2025-03-26）のバッチにも応答する
  if (Array.isArray(payload)) {
    const results = []
    for (const message of payload) {
      const handled = await handleMessage(message, request, env, url, deps)
      if (handled) results.push(handled.body)
    }
    if (results.length === 0) return new Response(null, { status: 202, headers: CORS_HEADERS })
    return jsonRpcResponse(results)
  }
  const handled = await handleMessage(payload, request, env, url, deps)
  if (!handled) return new Response(null, { status: 202, headers: CORS_HEADERS })
  return jsonRpcResponse(handled.body, handled.httpStatus)
}
