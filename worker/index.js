// 静的アセット配信 + RouteSearch本番APIへのプロキシ + 地名検索（Nominatim）。
// APIはCORSヘッダを返さないため、ブラウザからは同一オリジンの /api/* を叩く。
// 同一アカウントのworkers.dev同士のfetchは1042になるためService Binding経由で呼ぶ。
import { authenticateApiKey, handleBillingRoutes, recordUsage } from "./billing.js"
import { handleMcp } from "./mcp.js"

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

// ---------- フレンドリーAPI（緯度経度・IC名で叩ける形） ----------
// 既存の計算機UIは node_id 形式で /api/fare を使うため、その形は従来どおり素通しする。
// 緯度経度（"35.6812,139.7671"）・IC名・format=simple のときだけこちらで解決して平らなJSONを返す。
let icNodesCache = null

// 料金計算に未接続のノード（2026-12-20 ノード全数調査で登録した8件＋
// 同日公式照合で追加した12件＝早坂町と山陰近畿自動車道の供用中無料区間11件）。
// エンジン側の料金接続（エッジ分割・料金ペア登録・事前計算再生成）が
// 済むまでは検索候補に出さない。候補に出るのに404になる状態を避けるため。
// public/ic-nodes.json からも外してある（ウィジェット・トップフォームの
// ローカル候補用）。ノード自体のデータは node-meta.json の座標表と
// エンジン側 nodes.json に残っている。
// 復帰手順: 料金接続と本番回答を確認したら、ic-nodes.json に行を戻し
// （大栄JCTはJCTなので元々 ic-nodes.json には無い）、このリストから消す。
const FARE_UNCONNECTED_NODES = [
  { node_id: "KYUSHU_CHUO-HINOKAGE", name: "日之影深角", yomi: "ひのかげふかすみ" },
  { node_id: "KENODO-DAIEI-JCT", name: "大栄JCT", yomi: "たいえい" },
  { node_id: "SANEN-HAMAMATSU-INASA-KITA", name: "浜松いなさ北", yomi: "はままついなさきた" },
  { node_id: "SANIN_KINKI-03", name: "福部", yomi: "ふくべ" },
  { node_id: "SANIN_KINKI-04", name: "大谷", yomi: "おおたに" },
  { node_id: "SANIN_KINKI-05", name: "岩美", yomi: "いわみ" },
  { node_id: "SANIN_KINKI-06", name: "浦富", yomi: "うらどめ" },
  { node_id: "SANIN_KINKI-07", name: "東浜", yomi: "ひがしはま" },
  { node_id: "SANIN_KINKI-08", name: "居組", yomi: "いぐみ" },
  { node_id: "SANIN_KINKI-09", name: "新温泉浜坂", yomi: "しんおんせんはまさか" },
  { node_id: "SANIN_KINKI-10", name: "久斗", yomi: "くど" },
  { node_id: "SANIN_KINKI-11", name: "余部", yomi: "あまるべ" },
  { node_id: "SANIN_KINKI-12", name: "香住", yomi: "かすみ" },
  { node_id: "SANIN_KINKI-13", name: "佐津", yomi: "さつ" },
  // ハーバーハイウェイ（神戸市、1区間150円・2区間300円）。阪神高速との
  // 乗継割引はなく別途料金が必要で、一般道経由乗継も割引対象のため
  // 一律加算はしない。via にランプを明示した場合のみ加算する
  // （parseHarborVia）。端点・候補としては出さず portal 接続もしない。
  { node_id: "HARBOR-01", name: "新港ランプ", yomi: "しんこうらんぷ" },
  { node_id: "HARBOR-02", name: "摩耶ランプ", yomi: "まやらんぷ" },
  { node_id: "HARBOR-03", name: "高羽ランプ", yomi: "たかはらんぷ" },
  // 富士吉田・中央道側は中央道と一般道の連絡が無く端点にできない
  // （no_general_access）。一般道出入りは双子の東富士五湖道路側
  // （HIGASHI_FUJIGOKO-04）が担い、そちらは候補に残る。同名・同読みの
  // ため名前指定は双子側に解決される。
  { node_id: "CHUO_FUJIYOSHIDA-13", name: "富士吉田", yomi: "ふじよしだ" },
  // 2026-12-21 .63全数走査で追加。出入り可なのに自ペア以外全無回答
  // （料金未接続）の堺泉北道路4件・川平有料道路2件。山陰近畿11件等は
  // 上のリストで除外済み、波野〜一の宮はローカル合成があるため候補に残す。
  // 同走査で候補（ic-nodes.json）に残っていた出入り不可（entry/exit=no）
  // の24件。本線料金所15件と一般道出入りなしの接続点9件で、端点に
  // 選ぶと必ず404になるため候補から外す。料金接続の問題ではないので、
  // 出入り可に変わったら ic-nodes.json に戻してこのリストから消す。
  { node_id: "BANETSU-04", name: "新鶴PA", yomi: "にいつる" },
  { node_id: "HIGASHI_KANTO-06", name: "千葉西", yomi: "ちばにし" },
  { node_id: "HOKURIKU-12", name: "小矢部東本線", yomi: "おやべひがしほんせん" },
  { node_id: "SANRIKU-05", name: "鳴瀬奥松島本線", yomi: "なるせおくまつしまほんせん" },
  { node_id: "SHIN_KUKO-11", name: "宮野木", yomi: "みやのぎ" },
  { node_id: "TEN-KANTO08Y-04", name: "金沢自然公園", yomi: "かなざわしぜんこうえん" },
  { node_id: "TEN-TOHOKU01-00", name: "浦和本線", yomi: "うらわほんせん" },
  { node_id: "TOHOKU_CHUO-08", name: "米沢北本線", yomi: "よねざわきたほんせん" },
  { node_id: "TWN-HIROSHIMA-03", name: "尾道本線", yomi: "おのみちほんせん" },
  { node_id: "TWN-KANSAI-17", name: "佐用本線", yomi: "さようほんせん" },
  { node_id: "TWN-KYUSHU_CHUO-00", name: "日奈久本線", yomi: "ひなぐほんせん" },
  { node_id: "TWN-KYUSHU_MINAMI-00", name: "門川本線", yomi: "かどがわほんせん" },
  { node_id: "TWN-KYUSHU_MINAMI-05", name: "鹿児島本線", yomi: "かごしまほんせん" },
  { node_id: "TWN-KYUSHU_MINAMI-20", name: "清武南本線", yomi: "きよたけみなみほんせん" },
  { node_id: "TWN-SHIKOKU-00", name: "徳島本線", yomi: "とくしまほんせん" },
  { node_id: "TWN-YAMAGUCHI-21", name: "美祢東", yomi: "みねひがし" },
  { node_id: "TWN-YAMAGUCHI-24", name: "宇部本線", yomi: "うべほんせん" },
  { node_id: "NGN-001", name: "一宮IC", yomi: "いちのみや" },
  { node_id: "NGN-018", name: "小牧IC", yomi: "こまき" },
  { node_id: "FKF-026", name: "福岡西", yomi: "ふくおかにし" },
  { node_id: "FKF-036", name: "福岡IC", yomi: "ふくおか" },
  { node_id: "FKK-017", name: "若戸", yomi: "わかと" },
  { node_id: "FKK-019", name: "門司IC", yomi: "もじ" },
  { node_id: "STN-162", name: "狩場本線", yomi: "かりばほんせん" },
]

// ハーバーハイウェイ明示加算。via に入口・出口ランプを2つ書く形を正と
// する（via=HARBOR-01;HARBOR-03 で2区間300円、名前指定も可）。
// ランプ1つだけでは区間数が決まらないため 400 で弾き、
// harbor_sections=1|2 の明示がある場合のみ受ける。推測で加算しない。
const HARBOR_RAMPS = {
  "HARBOR-01": { ord: 1, name: "新港ランプ" },
  "HARBOR-02": { ord: 2, name: "摩耶ランプ" },
  "HARBOR-03": { ord: 3, name: "高羽ランプ" },
}
const HARBOR_NAME_TO_ID = Object.fromEntries(
  Object.entries(HARBOR_RAMPS).map(([id, r]) => [r.name, id]),
)
const HARBOR_SECTION_YEN = 150

function parseHarborVia(viaInputs, searchParams) {
  const markers = []
  const rest = []
  for (const v of viaInputs) {
    const id = HARBOR_RAMPS[v] ? v : HARBOR_NAME_TO_ID[v]
    if (id) markers.push(id)
    else rest.push(v)
  }
  const sectionsParam = searchParams.get("harbor_sections")
  if (markers.length === 0 && !sectionsParam) {
    return { viaInputs: rest, harbor: null }
  }
  if (new Set(markers).size !== markers.length || markers.length > 2) {
    return { error: apiError(400, "harbor_via_invalid",
      "ハーバーハイウェイのランプ指定は入口・出口の2つまでです") }
  }
  let sections = null
  if (markers.length === 2) {
    sections = Math.abs(
      HARBOR_RAMPS[markers[0]].ord - HARBOR_RAMPS[markers[1]].ord)
  } else if (sectionsParam === "1" || sectionsParam === "2") {
    sections = Number(sectionsParam)
  } else if (sectionsParam) {
    return { error: apiError(400, "harbor_via_invalid",
      "harbor_sections は 1 または 2 です") }
  }
  if (!sections) {
    return { error: apiError(400, "harbor_sections_ambiguous",
      "ハーバーハイウェイの区間数が確定できません。" +
      "入口・出口のランプを2つ指定するか harbor_sections=1|2 を付けてください") }
  }
  return {
    viaInputs: rest,
    harbor: { sections, yen: HARBOR_SECTION_YEN * sections },
  }
}

function applyHarborSurcharge(body, harbor) {
  if (!harbor) return
  for (const key of ["normal", "etc", "midnight", "holiday", "applied"]) {
    if (body.toll[key] != null) body.toll[key] += harbor.yen
  }
  body.toll.harbor_sections = harbor.sections
  body.toll.harbor_surcharge_yen = harbor.yen
  if (Array.isArray(body.breakdown)) {
    body.breakdown.push({
      route_id: "HARBOR_HIGHWAY",
      route_name: "ハーバーハイウェイ",
      company_id: "KOBE_CITY",
      km: null, // 区間距離の公式値未取得。推測距離を入れない
      fare_share: harbor.yen,
    })
  }
  // distance_km / duration_min は変更しない（同上）
}

// 滝室坂道路（波野〜一の宮、6.3km・無料、2026-11-28開通）は既存高速網
// から孤立している。両端点がこの組の場合のみ Web 層でローカル合成し
// （0円・6.3km）、片端点のみは明示エラーにする（近傍IC差し替えで
// 別ICの料金を黙って返さない）。竹田阿蘇道路の開通で既存網に接続
// したらこの特例を外す。
const NAMINO_PAIR = ["NAKAKYUSHU-NAMINO", "NAKAKYUSHU-ICHINOMIYA"]
const NAMINO_NAMES = { "NAKAKYUSHU-NAMINO": "波野", "NAKAKYUSHU-ICHINOMIYA": "一の宮" }
function isNaminoPair(a, b) {
  return NAMINO_PAIR.includes(a) && NAMINO_PAIR.includes(b) && a !== b
}
function naminoLeg(fromId, toId) {
  return {
    fares: { normal: 0, etc: 0, midnight: 0, holiday: 0 },
    applied: { etc: 0, basis: null },
    distance_km: 6.3,
    breakdown: [{
      route_id: "NAKAKYUSHU", route_name: "中九州横断道路",
      company_id: "MLIT", km: 6.3, fare_share: 0,
    }],
    passed: [fromId, toId].map((id) => ({ node_id: id, name: NAMINO_NAMES[id] })),
    data_version: "2026-12-20.62",
  }
}

// 松江だんだん道路（川津・西尾・津田、無料）はエンジン graph に収録済み
// だが、事前計算シャード再生成（2027-01-01以降）まではゲートウェイが
// 新ノード発着に回答できない。松江JCT（SUPP-J33-28）発着のゲートウェイ
// 回答に無料区間の距離を足して Web 層で合成し、候補に出す。津田は
// 西尾・川津方面出入口のみのハーフICで、松江JCT方面への出入りは不可。
const MATSUE_DANDAN = {
  "MATSUE_DANDAN-KAWATSU": { name: "川津", kmFromJct: 5.2, ord: 1 },
  "MATSUE_DANDAN-NISHIO": { name: "西尾", kmFromJct: 2.6, ord: 2 },
  "MATSUE_DANDAN-TSUDA": { name: "津田", kmFromJct: 0.9, ord: 3 },
}
const MATSUE_JCT = "SUPP-J33-28"
function matsueBreakdownRow(km) {
  return {
    route_id: "MATSUE_DANDAN", route_name: "松江だんだん道路",
    company_id: "SHIMANE_PREF", km, fare_share: 0,
  }
}
// 松江だんだん道路内・発着の leg を合成する。対象外は null、
// 方向制限違反は { forbidden: true }、ゲートウェイ失敗は { status }。
async function matsueLeg(env, fromId, toId, vehicleClass, departure) {
  const f = MATSUE_DANDAN[fromId]
  const t = MATSUE_DANDAN[toId]
  if (!f && !t) return null
  if (f && t) {
    const km = Math.round(Math.abs(f.kmFromJct - t.kmFromJct) * 10) / 10
    const between = Object.entries(MATSUE_DANDAN)
      .filter(([, n]) => n.ord >= Math.min(f.ord, t.ord) && n.ord <= Math.max(f.ord, t.ord))
      .sort((a, b) => (f.ord < t.ord ? a[1].ord - b[1].ord : b[1].ord - a[1].ord))
    return {
      fares: { normal: 0, etc: 0, midnight: 0, holiday: 0 },
      applied: { etc: 0, basis: null },
      distance_km: km,
      breakdown: [matsueBreakdownRow(km)],
      passed: between.map(([id, n]) => ({ node_id: id, name: n.name })),
      data_version: "2026-12-20.62",
    }
  }
  // 津田⇔松江JCT方面は出入り不可
  if (fromId === "MATSUE_DANDAN-TSUDA" || toId === "MATSUE_DANDAN-TSUDA") {
    return { forbidden: true }
  }
  const { status, data } = await callGatewayFare(
    env, f ? MATSUE_JCT : fromId, t ? MATSUE_JCT : toId, vehicleClass, departure,
  )
  if (status !== 200 || !data) return { status }
  const node = f ?? t
  const chain = Object.entries(MATSUE_DANDAN)
    .filter(([, n]) => n.ord >= node.ord)
    .sort((a, b) => (f ? a[1].ord - b[1].ord : b[1].ord - a[1].ord))
    .map(([id, n]) => ({ node_id: id, name: n.name }))
  return {
    ...data,
    distance_km: data.distance_km == null
      ? null
      : Math.round((data.distance_km + node.kmFromJct) * 10) / 10,
    breakdown: f
      ? [matsueBreakdownRow(node.kmFromJct), ...(data.breakdown ?? [])]
      : [...(data.breakdown ?? []), matsueBreakdownRow(node.kmFromJct)],
    passed: f
      ? [...chain, ...(data.passed ?? [])]
      : [...(data.passed ?? []), ...chain],
  }
}

// 本別JCTはハーフJCTで、釧路方面（本別IC・浦幌〜釧路別保）と足寄ICの
// 相互通行ができない。エンジン側は graph restricted_pairs で遮断するが、
// 事前計算シャード再生成まではゲートウェイが直通料金を返すため、
// Web 層でも端点の組で弾く。
const DOTO_KUSHIRO_SIDE = new Set([
  "DOTO-12",
  ...Array.from({ length: 9 }, (_, i) => `SUPP-FREE19-${131 + i}`),
])
function isDotoForbiddenPair(a, b) {
  return (DOTO_KUSHIRO_SIDE.has(a) && b === "DOTO-13") ||
    (DOTO_KUSHIRO_SIDE.has(b) && a === "DOTO-13")
}

// 池田木部第二（HSN-112B）は第一（HSN-112）と同一料金地点（阪神公式
// 料金ガイドでも「池田木部」単一表記）で、kvペアも複製済み。ゲート
// ウェイのKV同期までは第一として問い合わせる。
const GATEWAY_ALIAS = { "HSN-112B": "HSN-112" }

// 高速八重洲線の長期閉鎖（2025-04-05〜2035年度、首都高公式）で利用できない
// 出入口。検索候補・最寄りIC解決から外し（ic-nodes.json からも除外済み）、
// 直接指定時は閉鎖中である旨を返す。東銀座出口・汐留出入口は利用可能なため
// 対象外。ノード自体はエンジン側 nodes.json と node-meta.json に残してある。
// 復帰手順: 再開したら ic-nodes.json に行を戻し、このリストから消す。
const CLOSED_NODES = [
  { node_id: "STN-013", name: "八重洲", yomi: "やえす" },
  { node_id: "STN-014", name: "丸の内", yomi: "まるのうち" },
  // 新富町出口は2026-10-18廃止（首都高公式）。ic-nodes.json からも除外済み
  { node_id: "STN-003", name: "新富町", yomi: "しんとみちょう", abolished: true },
]
const CLOSED_IDS = new Set(CLOSED_NODES.map((n) => n.node_id))

function closedError(node) {
  return apiError(
    404,
    "ic_closed",
    node.abolished
      ? `${node.name}出口は2026年10月18日に廃止されたため利用できません`
      : `${node.name}は高速八重洲線の長期閉鎖（2035年度まで）のため利用できません`,
  )
}
const FARE_UNCONNECTED_IDS = new Set(FARE_UNCONNECTED_NODES.map((n) => n.node_id))

function unconnectedError(node) {
  return apiError(
    404,
    "ic_not_available",
    `${node.name}は現在料金計算に対応していません`,
  )
}

async function loadIcNodes(url, env) {
  if (icNodesCache) return icNodesCache
  const res = await env.ASSETS.fetch(new URL("/ic-nodes.json", url.origin).toString())
  const rows = await res.json()
  icNodesCache = rows.map(([node_id, name, route_name, kind, lat, lon, yomi]) => ({
    node_id, name, route_name, kind, lat, lon, yomi: yomi ?? "",
  }))
  return icNodesCache
}

// ---------- ゲートウェイ応答の補正（2026-12-20 バグ報告対応） ----------
// 事前計算シャードには (a) breakdown.route_name が内部IDのままの行、
// (b) 距離未登録の区間が km=0 になり distance_km が過少になるレコードが
// 含まれる。シャード再生成まではここで補正する:
// - route_name は node-meta.json の路線名表で置換
// - km=0 かつ fare_share>0 の行は距離不明として km=null（0kmと偽らない）
// - distance_km は passed セグメント距離表で全区間引けた場合のみ補正値、
//   引けない区間があれば null（過少な値を返さない。直線距離で代用しない）
//   表は public/segment-distances.json（data 2026-12-21.63 の全出現区間、
//   segment_correction.mjs 系の生成。未知km行が1行だけなら総距離から
//   逆算して埋める fillSingleUnknownRowKm は維持）
// - breakdown 空の leg は passed ノードの路線名から route を組み立てる
// - passed 座標は node-meta.json（全2683ノードに座標）で補完
let nodeMetaCache = null
async function loadNodeMeta(url, env) {
  if (nodeMetaCache) return nodeMetaCache
  const res = await env.ASSETS.fetch(new URL("/node-meta.json", url.origin).toString())
  nodeMetaCache = await res.json()
  return nodeMetaCache
}

// ---------- 端点制限の補正（2026-12-20 ノード全数修正） ----------
// 事前計算シャード再生成までは、ゲートウェイ応答が旧データのままで
// 方向違反・ETC専用違反を素通り／近傍差し替えで打ち消す場合がある。
// public/node-restrictions.json（エンジン nodes.json から生成）の
// [route, ord, ord_group, entry, exit, entry_dir, exit_dir,
//  entry_etc_dir, exit_etc_dir] で Web 層でも同じ判定を効かせる。
let restrictionsCache = null
async function loadRestrictions(url, env) {
  if (restrictionsCache) return restrictionsCache
  try {
    const res = await env.ASSETS.fetch(
      new URL("/node-restrictions.json", url.origin).toString(),
    )
    restrictionsCache = res.ok ? (await res.json()).nodes : {}
  } catch {
    restrictionsCache = {}
  }
  return restrictionsCache
}

function ordSignRes(a, b) {
  if (!a || !b || !a[0] || a[0] !== b[0]) return null
  if ((a[2] ?? "") !== (b[2] ?? "")) return null
  if (a[1] == null || b[1] == null) return null
  const d = b[1] - a[1]
  return d > 0 ? 1 : d < 0 ? -1 : 0
}

// 計算前に確定する硬い違反（出入り不可・同一路線の方面違反）
function hardViolation(fromId, toId, res) {
  const f = res[fromId]
  const t = res[toId]
  if (f && f[3] === "no") return `entry_not_allowed: ${fromId}`
  if (t && t[4] === "no") return `exit_not_allowed: ${toId}`
  const sign = ordSignRes(f, t)
  if (sign && f && f[5] != null && sign !== f[5]) {
    return `entry_direction_not_allowed: ${fromId}`
  }
  if (sign && t && t[6] != null && sign !== t[6]) {
    return `exit_direction_not_allowed: ${toId}`
  }
  return null
}

// ゲートウェイ応答への後段判定。passed から端点の実進行方向を求め、
// 方面違反なら理由文字列を返し、ETC専用端点なら通常料金を抑制する。
function applyRestrictions(data, fromId, toId, res) {
  const f = res[fromId]
  const t = res[toId]
  if (!f && !t) return null
  let entrySign = ordSignRes(f, t)
  let exitSign = entrySign
  const passed = (data.passed ?? []).map((n) => res[n.node_id])
  if (entrySign === null) {
    for (const n of passed.slice(1)) {
      const sign = ordSignRes(f, n)
      if (sign) { entrySign = sign; break }
    }
  }
  if (exitSign === null) {
    for (const n of [...passed.slice(0, -1)].reverse()) {
      const sign = ordSignRes(n, t)
      if (sign) { exitSign = sign; break }
    }
  }
  if (f && f[5] != null && entrySign && entrySign !== f[5]) {
    return `entry_direction_not_allowed: ${fromId}`
  }
  if (t && t[6] != null && exitSign && exitSign !== t[6]) {
    return `exit_direction_not_allowed: ${toId}`
  }
  let etcRestricted = (f && f[3] === "etc") || (t && t[4] === "etc")
  if (!etcRestricted && f && f[7] != null) {
    etcRestricted = entrySign === null || entrySign === f[7]
  }
  if (!etcRestricted && t && t[8] != null) {
    etcRestricted = exitSign === null || exitSign === t[8]
  }
  if (etcRestricted && data.fares) data.fares.normal = null
  return null
}

let segmentDistCache = null
async function loadSegmentDist(url, env) {
  if (segmentDistCache) return segmentDistCache
  try {
    const res = await env.ASSETS.fetch(new URL("/segment-distances.json", url.origin).toString())
    segmentDistCache = res.ok ? await res.json() : null
  } catch {
    segmentDistCache = null
  }
  return segmentDistCache
}

// passed ノード列のセグメント距離合計。全区間引けなければ null。
function segmentDistanceKm(passed, seg) {
  if (!seg || !passed || passed.length < 2) return null
  if (!seg._index) {
    seg._index = new Map(seg.nodes.map((id, i) => [id, i]))
    seg._adj = seg.adj.map((row) => new Map(row))
  }
  let total10 = 0
  for (let i = 0; i < passed.length - 1; i++) {
    const a = seg._index.get(passed[i].node_id)
    const b = seg._index.get(passed[i + 1].node_id)
    if (a === undefined || b === undefined) return null
    const d = seg._adj[a].get(b)
    if (d === undefined) return null
    total10 += d
  }
  return Math.round(total10) / 10
}

function fixBreakdown(rows, meta) {
  return (rows ?? []).map((row) => ({
    ...row,
    route_name:
      (row.route_name === row.route_id || !row.route_name) &&
      meta.routeNames[row.route_id]
        ? meta.routeNames[row.route_id]
        : row.route_name,
    km: row.km === 0 && row.fare_share > 0 ? null : row.km,
  }))
}

// leg の路線名列。breakdown がある場合はその route_name 連結（従来どおり）。
// breakdown 空（published 等、.63で回答の38%）は passed ノードの路線名
// （node-restrictions.json の route → node-meta.json の路線名表）から
// 組み立て、passed も無ければ from/to の route_name で埋める。
// route が空文字になる表示異常（東京→御殿場等）を防ぐ。
function legRouteNames(leg, meta, restrictions, fromNode, toNode) {
  const names = []
  const push = (name) => {
    if (name && names[names.length - 1] !== name) names.push(name)
  }
  for (const seg of leg.breakdown ?? []) push(seg.route_name)
  if (names.length > 0) return names
  for (const entry of leg.passed ?? []) {
    const route = restrictions?.[entry.node_id]?.[0]
    push(route ? meta.routeNames[route] : entry.route_name)
  }
  if (names.length === 0) {
    push(leg.from?.route_name ?? fromNode?.route_name)
    push(leg.to?.route_name ?? toNode?.route_name)
  }
  return names
}

function hasUnknownKm(rows) {
  return (rows ?? []).some((r) => r.km === null)
}

// 未知km行が1行だけなら、補正済み総距離から逆算して埋める
function fillSingleUnknownRowKm(rows, totalKm) {
  if (!rows || totalKm == null) return
  const unknown = rows.filter((r) => r.km === null)
  if (unknown.length !== 1) return
  const known = rows.reduce((a, r) => a + (r.km ?? 0), 0)
  const rest = Math.round((totalKm - known) * 10) / 10
  if (rest >= 0) unknown[0].km = rest
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const COORD_RE = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/
const NODE_ID_RE = /^[A-Z0-9]+(?:[-_][A-Z0-9]+)+$/

function apiError(status, code, message, extra = {}) {
  return Response.json({ error: { code, message, ...extra } }, { status })
}

// ひらがな・カタカナ入力を読み仮名と照合するための正規化。
// カタカナ→ひらがな、末尾の「IC」「いしー」を落とす。
function normalizeKana(value) {
  return foldYomi(
    value
      .trim()
      .replace(/(IC|ＩＣ)$/i, "")
      .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
      .replace(/いしー$/, ""),
  )
}

// ぢ/づ・じ/ずの表記差を吸収する（例: 小千谷おぢや・安曇野あづみのを
// おじや・あずみのでも引けるように。保存する読み自体は公式表記のまま）
function foldYomi(value) {
  return value.replace(/ぢ/g, "じ").replace(/づ/g, "ず")
}

const KANA_RE = /[ぁ-んァ-ヶ]/

// 入力（緯度経度 / IC名 / node_id）をICに解決する。失敗時は { error: Response }
async function resolvePoint(input, url, env) {
  const value = (input ?? "").trim()
  if (!value) return { error: apiError(400, "missing_point", "from / to が必要です") }
  const nodes = await loadIcNodes(url, env)
  const coord = value.match(COORD_RE)
  if (coord) {
    const lat = Number(coord[1])
    const lon = Number(coord[2])
    if (lat < 20 || lat > 46 || lon < 122 || lon > 154) {
      return { error: apiError(400, "invalid_coordinates", "緯度経度が日本の範囲外です") }
    }
    const ranked = nodes
      .filter((n) => n.lat != null && n.lon != null)
      .map((n) => ({ node: n, km: haversineKm(lat, lon, n.lat, n.lon) }))
      .sort((a, b) => a.km - b.km)
    const best = ranked[0]
    // 最寄りが方向制限等で無回答の場合に備え、近傍候補も保持する
    // （friendlyFare が代替ICを選ぶ。IC名直接指定では使わない）。
    const candidates = ranked
      .filter((c) => c.km <= best.km + 30)
      .slice(0, 6)
      .map((c) => ({ node: c.node, distanceKm: Math.round(c.km * 10) / 10 }))
    return {
      input: value,
      node: best.node,
      distanceKm: Math.round(best.km * 10) / 10,
      candidates,
    }
  }
  if (NODE_ID_RE.test(value)) {
    const unconnected = FARE_UNCONNECTED_NODES.find((n) => n.node_id === value)
    if (unconnected) return { error: unconnectedError(unconnected) }
    const closed = CLOSED_NODES.find((n) => n.node_id === value)
    if (closed) return { error: closedError(closed) }
    const node = nodes.find((n) => n.node_id === value)
    if (node) return { input: value, node, distanceKm: 0 }
    return { input: value, node: { node_id: value, name: value, route_name: "" }, distanceKm: 0 }
  }
  const key = value.replace(/(IC|ＩＣ|JCT|ＪＣＴ)$/i, "")
  // 料金未接続ノードを名前・読みで直接指定された場合も、候補に出さない
  // 方針と整合する応答を返す（素の404や曖昧エラーにしない）。
  // 同名の既存ICがある場合（大谷・東浜）はそちらを優先し、未接続側は
  // node_id 直接指定でのみ ic_not_available を返す
  const unconnectedByName = nodes.some((n) => n.name === key)
    ? null
    : FARE_UNCONNECTED_NODES.find(
        (n) => n.name.replace(/(IC|JCT)$/i, "") === key,
      )
  if (unconnectedByName) return { error: unconnectedError(unconnectedByName) }
  const closedByName = CLOSED_NODES.find((n) => n.name === key)
  if (closedByName) return { error: closedError(closedByName) }
  const exact = nodes.filter((n) => n.name === key)
  let pool = exact.length > 0 ? exact : nodes.filter((n) => n.name.startsWith(key))
  if (pool.length === 0 && KANA_RE.test(key)) {
    // ひらがな・カタカナ入力は読み仮名で解決する（完全一致→前方一致）
    const kana = normalizeKana(key)
    const closedByYomi = CLOSED_NODES.find((n) => n.yomi === kana)
    if (closedByYomi) return { error: closedError(closedByYomi) }
    const yomiExact = nodes.filter((n) => foldYomi(n.yomi) === kana)
    // 読み完全一致が未接続ノードだけの場合（例: かすみ=香住、既存ICは
    // 霞が関のかすみがせき前方一致のみ）は前方一致に吸われず未接続を返す
    if (yomiExact.length === 0) {
      const unconnectedExactYomi = FARE_UNCONNECTED_NODES.find(
        (n) => foldYomi(n.yomi) === kana,
      )
      if (unconnectedExactYomi) {
        return { error: unconnectedError(unconnectedExactYomi) }
      }
    }
    pool = yomiExact.length > 0
      ? yomiExact
      : nodes.filter((n) => foldYomi(n.yomi).startsWith(kana))
    if (pool.length === 0) {
      // 既存ICに当たらない読みが未接続ノードの読みに当たる場合
      // （例: はままついなさ は既存の浜松いなさに当たるので対象外）
      const unconnectedByYomi = FARE_UNCONNECTED_NODES.find(
        (n) => n.yomi === kana || (kana.length >= 3 && n.yomi.startsWith(kana)),
      )
      if (unconnectedByYomi) return { error: unconnectedError(unconnectedByYomi) }
      const closedByYomiPrefix = CLOSED_NODES.find(
        (n) => kana.length >= 2 && n.yomi.startsWith(kana),
      )
      if (closedByYomiPrefix) return { error: closedError(closedByYomiPrefix) }
    }
  }
  if (pool.length === 0) {
    // 漢字の前方一致で未接続ノードだけが該当する場合も同じ応答にする
    const unconnectedByPrefix = FARE_UNCONNECTED_NODES.find(
      (n) => key.length >= 2 && n.name.startsWith(key),
    )
    if (unconnectedByPrefix) return { error: unconnectedError(unconnectedByPrefix) }
    const closedByPrefix = CLOSED_NODES.find(
      (n) => key.length >= 2 && n.name.startsWith(key),
    )
    if (closedByPrefix) return { error: closedError(closedByPrefix) }
    return { error: apiError(404, "ic_not_found", `ICが見つかりません: ${value}`) }
  }
  // 同名でも同じ場所（名古屋IC等）なら1つに絞れる。離れた同名ICがある場合は候補を返す。
  const first = pool[0]
  const far = pool.filter(
    (n) => haversineKm(first.lat, first.lon, n.lat, n.lon) > 5,
  )
  if (far.length > 0) {
    return {
      error: apiError(400, "ambiguous_ic", `同名のICが複数あります: ${value}`, {
        candidates: pool.slice(0, 10).map((n) => ({
          node_id: n.node_id, name: n.name, route_name: n.route_name, lat: n.lat, lon: n.lon,
        })),
      }),
    }
  }
  return { input: value, node: first, distanceKm: 0 }
}

const VEHICLE_MAP = {
  light: "light", "軽自動車": "light", "軽": "light",
  ordinary: "ordinary", "普通車": "ordinary", "普通": "ordinary",
  medium: "medium", "中型車": "medium", "中型": "medium",
  large: "large", "大型車": "large", "大型": "large",
  extra_large: "extra_large", "特大車": "extra_large", "特大": "extra_large",
}

function parseDeparture(value) {
  if (!value) {
    // 既定は現在時刻（JST）
    const now = new Date(Date.now() + 9 * 3600 * 1000)
    return now.toISOString().replace(/\.\d{3}Z$/, "+09:00")
  }
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}+09:00`
  return value.trim()
}

async function callGatewayFare(env, fromId, toId, vehicleClass, departure) {
  const target = new URL(API_ORIGIN)
  target.pathname = "/v1/fare"
  target.search = new URLSearchParams({
    from: fromId, to: toId, class: vehicleClass, departure,
  }).toString()
  const upstream = env.GATEWAY
    ? await env.GATEWAY.fetch(target.toString(), { headers: { accept: "application/json" } })
    : await fetch(target.toString(), { headers: { accept: "application/json" } })
  const data = await upstream.json().catch(() => null)
  return { status: upstream.status, data }
}

const DISCOUNT_LABEL = { holiday: "休日割引", midnight: "深夜割引" }

async function friendlyFare(url, env) {
  const q = url.searchParams
  const vehicleRaw = q.get("vehicle") ?? q.get("class") ?? "ordinary"
  const vehicleClass = VEHICLE_MAP[vehicleRaw]
  if (!vehicleClass) {
    return apiError(400, "invalid_vehicle", `車種が不正です: ${vehicleRaw}`, {
      allowed: ["軽自動車", "普通車", "中型車", "大型車", "特大車"],
    })
  }
  const departure = parseDeparture(q.get("departure"))
  const viaInputsRaw = (q.get("via") ?? "").split(";").map((v) => v.trim()).filter(Boolean)
  // ハーバーマーカーは resolvePoint（未接続として弾く）に渡す前に除去する
  const harborParsed = parseHarborVia(viaInputsRaw, q)
  if (harborParsed.error) return harborParsed.error
  const viaInputs = harborParsed.viaInputs
  const points = []
  for (const input of [q.get("from"), ...viaInputs, q.get("to")]) {
    const resolved = await resolvePoint(input, url, env)
    if (resolved.error) return resolved.error
    points.push(resolved)
  }

  const restrictions = await loadRestrictions(url, env)
  // 地名・座標指定で最寄りICが方向制限等で無回答になる場合は、
  // 近くの使えるICの組み合わせから料金＋下道距離で一番良いものを選ぶ。
  // IC名・node_id 直接指定（candidates なし）は対象外で、無回答のまま返す。
  if (points.length === 2 && (points[0].candidates || points[1].candidates)) {
    const fromCands = points[0].candidates ??
      [{ node: points[0].node, distanceKm: points[0].distanceKm }]
    const toCands = points[1].candidates ??
      [{ node: points[1].node, distanceKm: points[1].distanceKm }]
    const usable = async (f, t) => {
      if (hardViolation(f.node.node_id, t.node.node_id, restrictions)) return null
      if (isDotoForbiddenPair(f.node.node_id, t.node.node_id)) return null
      const { status, data } = await callGatewayFare(
        env,
        GATEWAY_ALIAS[f.node.node_id] ?? f.node.node_id,
        GATEWAY_ALIAS[t.node.node_id] ?? t.node.node_id,
        vehicleClass, departure,
      )
      if (status !== 200 || !data) return null
      if (applyRestrictions(data, f.node.node_id, t.node.node_id, restrictions)) {
        return null
      }
      const fare = data.applied?.etc ?? data.fares?.etc ?? data.fares?.normal
      if (fare == null) return null
      // 下道距離は 30円/km 換算で料金に加算して比較する
      return fare + 30 * (f.distanceKm + t.distanceKm)
    }
    const nearestScore = await usable(fromCands[0], toCands[0])
    if (nearestScore === null) {
      let bestCombo = null
      let bestScore = Infinity
      for (const f of fromCands) {
        for (const t of toCands) {
          if (f === fromCands[0] && t === toCands[0]) continue
          if (f.node.node_id === t.node.node_id) continue
          const score = await usable(f, t)
          if (score !== null && score < bestScore) {
            bestScore = score
            bestCombo = [f, t]
          }
        }
      }
      if (bestCombo) {
        points[0] = { ...points[0], node: bestCombo[0].node, distanceKm: bestCombo[0].distanceKm }
        points[1] = { ...points[1], node: bestCombo[1].node, distanceKm: bestCombo[1].distanceKm }
      }
    }
  }
  const legs = []
  for (let i = 0; i < points.length - 1; i++) {
    const fromId = points[i].node.node_id
    const toId = points[i + 1].node.node_id
    if (isNaminoPair(fromId, toId)) {
      legs.push(naminoLeg(fromId, toId))
      continue
    }
    if (NAMINO_PAIR.includes(fromId) || NAMINO_PAIR.includes(toId)) {
      const node = NAMINO_PAIR.includes(fromId) ? points[i].node : points[i + 1].node
      return unconnectedError({ name: NAMINO_NAMES[node.node_id] ?? node.name })
    }
    const matsue = await matsueLeg(env, fromId, toId, vehicleClass, departure)
    if (matsue) {
      if (matsue.forbidden) {
        return apiError(
          404,
          "route_not_found",
          `${points[i].node.name}ICから${points[i + 1].node.name}ICへは出入りできません（方面制限・出入口廃止等）`,
        )
      }
      if (matsue.status) {
        return apiError(
          matsue.status === 404 ? 404 : 502,
          matsue.status === 404 ? "route_not_found" : "upstream_error",
          matsue.status === 404
            ? `${points[i].node.name}ICから${points[i + 1].node.name}ICの料金データが見つかりません`
            : "料金計算に失敗しました",
        )
      }
      legs.push(matsue)
      continue
    }
    const hard = hardViolation(fromId, toId, restrictions) ??
      (isDotoForbiddenPair(fromId, toId) ? "doto_half_jct" : null)
    if (hard) {
      return apiError(
        404,
        "route_not_found",
        `${points[i].node.name}ICから${points[i + 1].node.name}ICへは出入りできません（方面制限・出入口廃止等）`,
      )
    }
    const { status, data } = await callGatewayFare(
      env, GATEWAY_ALIAS[fromId] ?? fromId, GATEWAY_ALIAS[toId] ?? toId,
      vehicleClass, departure,
    )
    if (status !== 200 || !data) {
      return apiError(
        status === 404 ? 404 : 502,
        status === 404 ? "route_not_found" : "upstream_error",
        status === 404
          ? `${points[i].node.name}ICから${points[i + 1].node.name}ICの料金データが見つかりません`
          : "料金計算に失敗しました",
      )
    }
    const violation = applyRestrictions(
      data, points[i].node.node_id, points[i + 1].node.node_id, restrictions,
    )
    if (violation) {
      return apiError(
        404,
        "route_not_found",
        `${points[i].node.name}ICから${points[i + 1].node.name}ICへは出入りできません（方面制限・出入口廃止等）`,
      )
    }
    legs.push(data)
  }

  const meta = await loadNodeMeta(url, env)
  for (const leg of legs) leg.breakdown = fixBreakdown(leg.breakdown, meta)
  const segDist = await loadSegmentDist(url, env)
  // 距離不明区間を含む leg はセグメント表で補正、引けなければ null
  for (const leg of legs) {
    if (hasUnknownKm(leg.breakdown) || leg.distance_km == null) {
      leg.distance_km = segmentDistanceKm(leg.passed, segDist)
      fillSingleUnknownRowKm(leg.breakdown, leg.distance_km)
    }
  }

  const sum = (fn) => {
    const values = legs.map(fn)
    return values.some((v) => v == null) ? null : values.reduce((a, b) => a + b, 0)
  }
  const distanceKm = sum((l) => l.distance_km)
  const bases = [...new Set(legs.map((l) => l.applied?.basis).filter(Boolean))]
  const routeNames = []
  legs.forEach((leg, i) => {
    for (const name of legRouteNames(
      leg, meta, restrictions, points[i].node, points[i + 1].node,
    )) {
      if (routeNames[routeNames.length - 1] !== name) routeNames.push(name)
    }
  })
  const pointView = (p) => ({
    input: p.input,
    ic: { node_id: p.node.node_id, name: p.node.name, route_name: p.node.route_name },
    distance_to_ic_km: p.distanceKm,
  })

  const body = {
    from: pointView(points[0]),
    ...(points.length > 2 ? { via: points.slice(1, -1).map(pointView) } : {}),
    to: pointView(points[points.length - 1]),
    vehicle_class: vehicleClass,
    departure,
    distance_km: distanceKm == null ? null : Math.round(distanceKm * 10) / 10,
    duration_min: distanceKm == null ? null : Math.round((distanceKm / 84) * 60),
    toll: {
      normal: sum((l) => l.fares?.normal),
      etc: sum((l) => l.fares?.etc),
      midnight: sum((l) => l.fares?.midnight),
      holiday: sum((l) => l.fares?.holiday),
      applied: sum((l) => l.applied?.etc),
      discount: bases.length === 1 ? (DISCOUNT_LABEL[bases[0]] ?? null) : null,
    },
    route: routeNames.join(" → "),
    data_version: legs[0].data_version ?? null,
  }
  if (q.get("details") === "full") {
    body.breakdown = legs.flatMap((l) => l.breakdown ?? [])
    body.passed = legs.flatMap((l) => l.passed ?? []).map((entry) => {
      const coord = meta.coords[entry.node_id]
      return {
        ...entry,
        lat: coord ? coord[0] : null,
        lon: coord ? coord[1] : null,
      }
    })
    // 通過ICの座標列（地図表示用の概形。道路形状そのものではない）
    body.geometry = body.passed
      .filter((entry) => entry.lat != null && entry.lon != null)
      .map((entry) => [entry.lat, entry.lon])
  }
  applyHarborSurcharge(body, harborParsed.harbor)
  return Response.json(body)
}

// IC検索。有料API・公開API・MCPで共用する。
// 漢字入力は従来どおりゲートウェイ /v1/nodes へプロキシし、
// ひらがな・カタカナ入力は読み仮名でローカル検索する（ゲートウェイは読み検索に未対応）。
async function searchNodes(searchParams, env, url) {
  const q = (searchParams.get("q") ?? "").trim()
  if (url && KANA_RE.test(q)) return searchNodesByYomi(q, env, url)
  const target = new URL(API_ORIGIN)
  target.pathname = "/v1/nodes"
  target.search = searchParams.toString()
  const upstream = env.GATEWAY
    ? await env.GATEWAY.fetch(target.toString(), { headers: { accept: "application/json" } })
    : await fetch(target.toString(), { headers: { accept: "application/json" } })
  const headers = new Headers(upstream.headers)
  headers.delete("set-cookie")
  // ゲートウェイ側データに料金未接続・閉鎖中ノードが入っても候補に出さない
  if (upstream.status === 200) {
    const data = await upstream.clone().json().catch(() => null)
    if (data && Array.isArray(data.nodes)) {
      data.nodes = data.nodes.filter(
        (n) => !FARE_UNCONNECTED_IDS.has(n.node_id) && !CLOSED_IDS.has(n.node_id),
      )
      headers.delete("content-length")
      return new Response(JSON.stringify(data), { status: upstream.status, headers })
    }
  }
  return new Response(upstream.body, { status: upstream.status, headers })
}

async function searchNodesByYomi(q, env, url) {
  const kana = normalizeKana(q)
  if (!kana) return Response.json({ nodes: [] })
  const nodes = await loadIcNodes(url, env)
  const hits = []
  for (const [i, n] of nodes.entries()) {
    if (FARE_UNCONNECTED_IDS.has(n.node_id) || CLOSED_IDS.has(n.node_id)) continue
    const yomi = foldYomi(n.yomi)
    const rank = yomi === kana || n.name === q ? 0
      : yomi.startsWith(kana) ? 1
      : yomi.includes(kana) || n.name.includes(q) ? 2
      : -1
    if (rank >= 0) hits.push({ rank, i, node: n })
  }
  hits.sort((a, b) =>
    a.rank - b.rank || a.node.yomi.length - b.node.yomi.length || a.i - b.i)
  const picked = hits.slice(0, 20).map((h) => h.node)
  // route / company はローカルデータに無いので、名前でゲートウェイに問い合わせて補完する。
  // 補完に失敗しても候補自体は返す。
  const enriched = new Map()
  const names = [...new Set(picked.map((n) => n.name))].slice(0, 8)
  await Promise.all(names.map(async (name) => {
    try {
      const target = new URL(API_ORIGIN)
      target.pathname = "/v1/nodes"
      target.search = new URLSearchParams({ q: name }).toString()
      const upstream = env.GATEWAY
        ? await env.GATEWAY.fetch(target.toString(), { headers: { accept: "application/json" } })
        : await fetch(target.toString(), { headers: { accept: "application/json" } })
      const data = await upstream.json().catch(() => null)
      for (const n of data?.nodes ?? []) enriched.set(n.node_id, n)
    } catch { /* 補完なしで返す */ }
  }))
  return Response.json({
    nodes: picked.map((n) => ({
      node_id: n.node_id,
      name: n.name,
      yomi: n.yomi,
      route: enriched.get(n.node_id)?.route ?? "",
      route_name: enriched.get(n.node_id)?.route_name ?? n.route_name,
      company: enriched.get(n.node_id)?.company ?? "",
      kind: n.kind,
      lat: n.lat,
      lon: n.lon,
    })),
  })
}

function isFriendlyFare(url) {
  if (url.pathname !== "/api/fare") return false
  const q = url.searchParams
  if (q.get("format") === "simple" || q.has("via") || q.has("vehicle") ||
      q.has("harbor_sections")) return true
  const from = (q.get("from") ?? "").trim()
  const to = (q.get("to") ?? "").trim()
  // node_id 同士は従来形式（計算機UI用）として素通しする
  return !(NODE_ID_RE.test(from) && NODE_ID_RE.test(to))
}


// 埋め込みウィジェット（他サイト）から叩けるよう、公開APIだけCORSを許可する。
function withCors(response) {
  const headers = new Headers(response.headers)
  headers.set("access-control-allow-origin", "*")
  return new Response(response.body, { status: response.status, headers })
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
    // ページURLの末尾スラッシュ無しは恒久リダイレクト（308）
    if (
      !url.pathname.endsWith("/") &&
      /^\/(route|ic|city|guide|legal|about|privacy|developers|widget|result)(\/[^.]*)?$/.test(url.pathname)
    ) {
      url.pathname += "/"
      return Response.redirect(url.toString(), 308)
    }
    if (url.pathname === "/api/geocode") {
      return withCors(await geocode(url))
    }
    // MCPサーバー（Claude / Cursor等から接続）。キーありは有料APIと同じカウント、
    // キーなしはIP単位のお試し制限（worker/mcp.js）。
    if (url.pathname === "/mcp") {
      return handleMcp(request, env, url, { friendlyFare, searchNodes })
    }
    // 販売基盤（認証・Checkout・Webhook・Portal）。既存の公開APIとは分離。
    const billing = await handleBillingRoutes(request, env, url)
    if (billing) return billing
    // キー必須の有料API。既存の /api/fare（プレイグラウンド・計算機）はキーなしのまま。
    if (url.pathname === "/api/v1/fare" || url.pathname === "/api/v1/nodes") {
      const auth = await authenticateApiKey(request, env)
      if (auth.error) return auth.error
      let response
      if (url.pathname === "/api/v1/fare") {
        const fareUrl = new URL(url)
        fareUrl.pathname = "/api/fare"
        response = await friendlyFare(fareUrl, env)
      } else {
        response = await searchNodes(url.searchParams, env, url)
      }
      if (response.status === 200 || response.status === 404) {
        await recordUsage(env, auth)
      }
      return response
    }
    if (isFriendlyFare(url)) {
      return withCors(await friendlyFare(url, env))
    }
    if (url.pathname === "/api/nodes") {
      // ウィジェットの予測検索フォールバックと計算機UIのIC候補が叩く
      return withCors(await searchNodes(url.searchParams, env, url))
    }
    if (url.pathname.startsWith("/api/")) {
      // node_id 形式の素通しでも料金未接続・閉鎖中ノードは同じ応答にする
      let aliasFrom = null
      let aliasTo = null
      if (url.pathname === "/api/fare") {
        for (const key of ["from", "to"]) {
          const value = (url.searchParams.get(key) ?? "").trim()
          const unconnected = FARE_UNCONNECTED_NODES.find(
            (n) => n.node_id === value,
          )
          if (unconnected) return unconnectedError(unconnected)
          const closed = CLOSED_NODES.find((n) => n.node_id === value)
          if (closed) return closedError(closed)
        }
        const fromId = (url.searchParams.get("from") ?? "").trim()
        const toId = (url.searchParams.get("to") ?? "").trim()
        if (isNaminoPair(fromId, toId)) {
          const leg = naminoLeg(fromId, toId)
          return Response.json({
            from: { node_id: fromId, name: NAMINO_NAMES[fromId], route: "NAKAKYUSHU", company: "MLIT" },
            to: { node_id: toId, name: NAMINO_NAMES[toId], route: "NAKAKYUSHU", company: "MLIT" },
            vehicle_class: url.searchParams.get("class") ?? "ordinary",
            distance_km: leg.distance_km,
            duration_min: Math.round((leg.distance_km / 84) * 60),
            fares: leg.fares,
            applied: leg.applied,
            breakdown: leg.breakdown,
            passed: leg.passed,
            data_version: leg.data_version,
          })
        }
        if (NAMINO_PAIR.includes(fromId) || NAMINO_PAIR.includes(toId)) {
          const id = NAMINO_PAIR.includes(fromId) ? fromId : toId
          return unconnectedError({ name: NAMINO_NAMES[id] })
        }
        if (isDotoForbiddenPair(fromId, toId)) {
          return Response.json(
            { error: "fare_not_available", reason: "doto_half_jct" },
            { status: 404 },
          )
        }
        // 松江だんだん道路発着は事前計算再生成まで Web 層で合成する
        // （計算機UIの node_id 形式にも同じ形で返す）
        const matsue = await matsueLeg(
          env, fromId, toId,
          url.searchParams.get("class") ?? "ordinary",
          parseDeparture(url.searchParams.get("departure")),
        )
        if (matsue) {
          if (matsue.forbidden) {
            return Response.json(
              { error: "fare_not_available", reason: "exit_direction_not_allowed: MATSUE_DANDAN-TSUDA" },
              { status: 404 },
            )
          }
          if (matsue.status) {
            return Response.json(
              { error: "fare_not_available" },
              { status: matsue.status === 404 ? 404 : 502 },
            )
          }
          const view = (id) => MATSUE_DANDAN[id]
            ? { node_id: id, name: MATSUE_DANDAN[id].name, route: "MATSUE_DANDAN", company: "SHIMANE_PREF" }
            : (id === fromId ? matsue.from : matsue.to)
          return Response.json({
            ...matsue,
            from: view(fromId),
            to: view(toId),
            vehicle_class: url.searchParams.get("class") ?? "ordinary",
            duration_min: matsue.distance_km == null
              ? null
              : Math.round((matsue.distance_km / 84) * 60),
          })
        }
        aliasFrom = GATEWAY_ALIAS[fromId] ? fromId : null
        aliasTo = GATEWAY_ALIAS[toId] ? toId : null
      }
      const target = new URL(API_ORIGIN)
      target.pathname = "/v1/" + url.pathname.slice("/api/".length)
      target.search = url.search
      if (aliasFrom) target.searchParams.set("from", GATEWAY_ALIAS[aliasFrom])
      if (aliasTo) target.searchParams.set("to", GATEWAY_ALIAS[aliasTo])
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
      let response = new Response(upstream.body, {
        status: upstream.status,
        headers,
      })
      // node_id 形式の料金応答にも同じ補正を適用する（計算機UI用）
      if (url.pathname === "/api/fare" && upstream.status === 200) {
        const data = await response.clone().json().catch(() => null)
        if (data && Array.isArray(data.breakdown)) {
          const restrictions = await loadRestrictions(url, env)
          const violation =
            hardViolation(
              url.searchParams.get("from"), url.searchParams.get("to"), restrictions,
            ) ??
            applyRestrictions(
              data,
              url.searchParams.get("from"),
              url.searchParams.get("to"),
              restrictions,
            )
          if (violation) {
            return Response.json(
              { error: "fare_not_available", reason: violation },
              { status: 404 },
            )
          }
          // 池田木部第二は第一として問い合わせたので表示を戻す
          if (aliasFrom && data.from?.node_id === GATEWAY_ALIAS[aliasFrom]) {
            data.from = { ...data.from, node_id: aliasFrom, name: "池田木部第二" }
          }
          if (aliasTo && data.to?.node_id === GATEWAY_ALIAS[aliasTo]) {
            data.to = { ...data.to, node_id: aliasTo, name: "池田木部第二" }
          }
          for (const entry of data.passed ?? []) {
            if (aliasFrom && entry.node_id === GATEWAY_ALIAS[aliasFrom]) {
              entry.node_id = aliasFrom
              entry.name = "池田木部第二"
            } else if (aliasTo && entry.node_id === GATEWAY_ALIAS[aliasTo]) {
              entry.node_id = aliasTo
              entry.name = "池田木部第二"
            }
          }
          const meta = await loadNodeMeta(url, env)
          data.breakdown = fixBreakdown(data.breakdown, meta)
          if (hasUnknownKm(data.breakdown) || data.distance_km == null) {
            const segDist = await loadSegmentDist(url, env)
            data.distance_km = segmentDistanceKm(data.passed, segDist)
            fillSingleUnknownRowKm(data.breakdown, data.distance_km)
            if ("duration_min" in data) {
              data.duration_min =
                data.distance_km == null
                  ? null
                  : Math.round((data.distance_km / 84) * 60)
            }
          }
          headers.delete("content-length")
          response = new Response(JSON.stringify(data), {
            status: upstream.status,
            headers,
          })
        }
      }
      // ウィジェットの予測検索（IC名候補）が他サイトから叩く
      return url.pathname === "/api/nodes" ? withCors(response) : response
    }
    // 投稿ごとのOGP画像（R2 kosoku-ogp、30日で自動削除）。
    // 画像生成は投稿前にMuse側スクリプトが行い、ここは配信と差し替えだけ。
    if (/^\/og\/[A-Za-z0-9_-]+\.webp$/.test(url.pathname)) {
      const obj = await env.OGP.get(url.pathname.slice(1))
      if (!obj) return new Response("not found", { status: 404 })
      return new Response(obj.body, {
        headers: {
          "content-type": "image/webp",
          "cache-control": "public, max-age=604800",
        },
      })
    }
    // /traffic/?og=<id> の時だけ og:image / twitter:image を投稿別画像に差し替える。
    // vars.OGP_PER_POST が "on" 以外なら今の固定OGPのまま（すぐ止められる）。
    if (
      url.pathname === "/traffic/" &&
      env.OGP_PER_POST === "on" &&
      /^[A-Za-z0-9_-]+$/.test(url.searchParams.get("og") ?? "")
    ) {
      const image = `https://kosoku-ryokin.com/og/${url.searchParams.get("og")}.webp`
      const response = await env.ASSETS.fetch(request)
      const html = (await response.text()).replaceAll(
        "https://kosoku-ryokin.com/traffic-ogp.png",
        image,
      )
      const headers = new Headers(response.headers)
      headers.delete("content-length")
      headers.set("cache-control", "public, max-age=300")
      return new Response(html, { status: response.status, headers })
    }
    if (url.pathname === "/ic-nodes.json") {
      // ウィジェットがIC候補のローカル検索用に他サイトから取得する。
      // 更新頻度が低いので1時間キャッシュさせる。
      const response = await env.ASSETS.fetch(request)
      const headers = new Headers(response.headers)
      headers.set("access-control-allow-origin", "*")
      headers.set("cache-control", "public, max-age=3600")
      return new Response(response.body, { status: response.status, headers })
    }
    return env.ASSETS.fetch(request)
  },
}

// 単体テスト用（worker/restrictions.test.mjs）
export const __restrictionsTest = {
  hardViolation, applyRestrictions, ordSignRes,
  isNaminoPair, naminoLeg, isDotoForbiddenPair, NAMINO_PAIR,
  parseHarborVia, applyHarborSurcharge, matsueLeg, MATSUE_DANDAN,
  legRouteNames, fixBreakdown, FARE_UNCONNECTED_NODES, CLOSED_NODES,
}
