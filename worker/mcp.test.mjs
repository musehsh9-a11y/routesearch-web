// 実行: node --test worker/mcp.test.mjs
import { test } from "node:test"
import assert from "node:assert/strict"

import { handleMcp } from "./mcp.js"

const deps = {
  friendlyFare: async (url) =>
    Response.json({
      from: url.searchParams.get("from"),
      to: url.searchParams.get("to"),
      toll: { normal: 14560, etc: 13040, applied: 13040 },
    }),
  searchNodes: async (params) =>
    Response.json({ nodes: [{ node_id: "TOMEI-30", name: params.get("q") }] }),
}

function mcpRequest(body, headers = {}) {
  return new Request("https://kosoku-ryokin.com/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  })
}

async function call(body, env = {}, headers) {
  const request = mcpRequest(body, headers)
  const res = await handleMcp(request, env, new URL(request.url), deps)
  return { status: res.status, json: res.status === 202 ? null : await res.json() }
}

test("initialize: クライアントのprotocolVersionを尊重する", async () => {
  const { status, json } = await call({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "0" } },
  })
  assert.equal(status, 200)
  assert.equal(json.result.protocolVersion, "2025-03-26")
  assert.equal(json.result.serverInfo.name, "kosoku-ryokin")
  assert.ok(json.result.capabilities.tools)
})

test("initialize: 未知のprotocolVersionは最新で返す", async () => {
  const { json } = await call({
    jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" },
  })
  assert.equal(json.result.protocolVersion, "2025-06-18")
})

test("notifications/initialized は202で応答なし", async () => {
  const { status, json } = await call({ jsonrpc: "2.0", method: "notifications/initialized" })
  assert.equal(status, 202)
  assert.equal(json, null)
})

test("tools/list: 2ツール", async () => {
  const { json } = await call({ jsonrpc: "2.0", id: 2, method: "tools/list" })
  assert.deepEqual(json.result.tools.map((t) => t.name), ["get_highway_toll", "search_interchange"])
  assert.deepEqual(json.result.tools[0].inputSchema.required, ["from", "to"])
})

test("tools/call get_highway_toll（キーなし）", async () => {
  const { status, json } = await call({
    jsonrpc: "2.0", id: 3, method: "tools/call",
    params: { name: "get_highway_toll", arguments: { from: "35.6812,139.7671", to: "34.7025,135.4959" } },
  })
  assert.equal(status, 200)
  const body = JSON.parse(json.result.content[0].text)
  assert.equal(body.toll.applied, 13040)
  assert.equal(json.result.isError, undefined)
})

test("tools/call search_interchange（キーなし）", async () => {
  const { json } = await call({
    jsonrpc: "2.0", id: 4, method: "tools/call",
    params: { name: "search_interchange", arguments: { q: "名古屋" } },
  })
  const body = JSON.parse(json.result.content[0].text)
  assert.equal(body.nodes[0].name, "名古屋")
})

test("未知のツールはJSON-RPCエラー", async () => {
  const { json } = await call({
    jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "nope", arguments: {} },
  })
  assert.equal(json.error.code, -32602)
})

test("未知のメソッドはJSON-RPCエラー", async () => {
  const { json } = await call({ jsonrpc: "2.0", id: 6, method: "resources/list" })
  assert.equal(json.error.code, -32601)
})

test("キーなしレート制限: 5回/分を超えると429", async () => {
  let count = 0
  const env = {
    DB: {
      prepare: () => ({
        bind: () => ({ first: async () => ({ count: ++count }) }),
      }),
    },
  }
  const body = {
    jsonrpc: "2.0", id: 7, method: "tools/call",
    params: { name: "search_interchange", arguments: { q: "東京" } },
  }
  for (let i = 0; i < 5; i++) {
    assert.equal((await call(body, env)).status, 200)
  }
  const sixth = await call(body, env)
  assert.equal(sixth.status, 429)
  assert.equal(sixth.json.error.data.code, "rate_limited")
})

test("無効なAPIキーは401のJSON-RPCエラー", async () => {
  const env = {
    DB: {
      prepare: () => ({ bind: () => ({ first: async () => null }) }),
    },
  }
  const { status, json } = await call(
    {
      jsonrpc: "2.0", id: 8, method: "tools/call",
      params: { name: "search_interchange", arguments: { q: "東京" } },
    },
    env,
    { authorization: "Bearer kr_live_invalid" },
  )
  assert.equal(status, 401)
  assert.ok(json.error.message)
})

test("GETは405、OPTIONSは204でCORS", async () => {
  const url = new URL("https://kosoku-ryokin.com/mcp")
  const get = await handleMcp(new Request(url), {}, url, deps)
  assert.equal(get.status, 405)
  const options = await handleMcp(new Request(url, { method: "OPTIONS" }), {}, url, deps)
  assert.equal(options.status, 204)
  assert.equal(options.headers.get("access-control-allow-origin"), "*")
  assert.match(options.headers.get("access-control-allow-headers"), /authorization/)
})
