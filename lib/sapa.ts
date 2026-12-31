import sapaData from "@/data/sapa.json"

// SA・PA詳細データ（生成: scripts/gen-sapa-data.py、元データは公式情報の事実のみ）
// facilities の null は「公式項目なし＝不明」で、false（なし）と区別する。
export type SapaShop = {
  name: string
  category?: string | null
  hours?: string | null
}

export type Sapa = {
  slug: string
  operator: string
  name: string
  type: string
  route: string
  direction: string | null
  prefecture: string
  address: string
  facilities: {
    shower: boolean | null
    bath: boolean | null
    lodging: boolean | null
    fuel: boolean | null
    ev: boolean | null
    dog_run: boolean | null
    laundry: boolean | null
    convenience: boolean | null
    restaurant: boolean | null
    food_court: boolean | null
    shop: boolean | null
    shop24h: boolean | null
    food24h: boolean | null
    toilet: boolean | null
    baby_room: boolean | null
    gas_station_hours: string | null
  }
  fees: {
    shower: string | number | null
    bath: string | number | null
    lodging: string | number | null
  }
  parking: { large: number | null; small: number | null }
  prev_ic: { name: string | null; km: number | null }
  next_ic: { name: string | null; km: number | null }
  official_url: string
  checked_date: string
  shops: SapaShop[]
}

export const sapaList = sapaData as unknown as Sapa[]
export const sapaBySlug = new Map(sapaList.map((s) => [s.slug, s]))

// 検索公開を試す路線（2026-12-31決定）。まず東名高速道路の上下線全部だけ
// noindexを外し、表示・クリックを見てから広げるか決める。
export const SAPA_INDEXED_ROUTES = new Set(["東名高速道路"])

// 施設名の表示用略記（データの正式名は変えない）
export const sapaShortName = (name: string) =>
  name.replaceAll("サービスエリア", "SA").replaceAll("パーキングエリア", "PA")

export const sapaTitle = (s: Sapa) =>
  s.direction ? `${s.name}（${s.direction}）` : s.name

// 同一路線・同一方向のデータ順（公式掲載順＝地理順）から隣のSA・PAを取る。
// 進行方向の前後は断定せず「隣」として出す。
export function sapaNeighbors(s: Sapa): { prev: Sapa | null; next: Sapa | null } {
  const group = sapaList.filter(
    (x) => x.route === s.route && x.direction === s.direction,
  )
  const i = group.findIndex((x) => x.slug === s.slug)
  return {
    prev: i > 0 ? group[i - 1] : null,
    next: i >= 0 && i + 1 < group.length ? group[i + 1] : null,
  }
}

// 一覧ページ用: 路線ごとにグループ化（データ順を維持）
export function sapaByRoute(): { route: string; items: Sapa[] }[] {
  const map = new Map<string, Sapa[]>()
  for (const s of sapaList) {
    const arr = map.get(s.route)
    if (arr) arr.push(s)
    else map.set(s.route, [s])
  }
  return [...map.entries()].map(([route, items]) => ({ route, items }))
}

// 設備バッジ定義。key6=true の主要設備は false のとき「なし」も出す。
// 風呂・ランドリーは不明（null）が多すぎるため出さない
// （諏訪湖SAの風呂は営業終了済みで、ありと誤表示しないためでもある）。
export const SAPA_FACILITY_BADGES: {
  key: keyof Sapa["facilities"]
  label: string
  key6?: boolean
}[] = [
  { key: "fuel", label: "給油", key6: true },
  { key: "ev", label: "EV充電", key6: true },
  { key: "shower", label: "シャワー", key6: true },
  { key: "food24h", label: "24時間食事", key6: true },
  { key: "dog_run", label: "ドッグラン", key6: true },
  { key: "lodging", label: "宿泊", key6: true },
  { key: "convenience", label: "コンビニ" },
  { key: "food_court", label: "フードコート" },
  { key: "restaurant", label: "レストラン" },
  { key: "shop24h", label: "24時間売店" },
  { key: "baby_room", label: "ベビールーム" },
  { key: "toilet", label: "トイレ" },
]

// 店舗カテゴリのグループ分け（データのcategory実態に合わせる）
const FOOD_CATEGORIES = new Set([
  "軽食・カフェ・レストラン",
  "フードコート",
  "レストラン",
  "スナック・フードコート",
  "テイクアウト",
  "カフェ",
  "飲食店",
  "食堂",
  "専門店グルメ",
  "ベーカリー",
  "お弁当＆デリ",
  "イートイン",
])
const SHOP_CATEGORIES = new Set([
  "お土産・産直販売",
  "おみやげ",
  "ショッピング",
  "専門店ショッピング",
  "売店",
  "食品",
  "衣服・服飾雑貨",
  "コンビニ",
  "コンビニエンスストア",
  "生活・暮らし・日用雑貨",
])

export type ShopGroup = "食事" | "お土産・売店" | "24時間" | "その他施設"

export function shopGroups(shop: SapaShop): ShopGroup[] {
  const groups: ShopGroup[] = []
  const cat = shop.category ?? ""
  if (FOOD_CATEGORIES.has(cat) || cat.includes("食堂") || cat.includes("カフェ"))
    groups.push("食事")
  else if (SHOP_CATEGORIES.has(cat)) groups.push("お土産・売店")
  else groups.push("その他施設")
  if (shop.hours && shop.hours.includes("24時間")) groups.push("24時間")
  return groups
}
