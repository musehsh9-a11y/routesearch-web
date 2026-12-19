export type City = {
  slug: string
  name: string
  /** 代表IC（hubs.json の slug） */
  hub: string
  /** 代替IC（hubs.json の slug） */
  altHubs: string[]
  note: string
}

export const cities: City[] = [
  {
    slug: "tokyo",
    name: "東京",
    hub: "tokyo",
    altHubs: ["yokohama-machida", "atsugi"],
    note: "東京ICは東名高速道路の起点です。神奈川方面からは横浜町田IC・厚木ICが代表的な入口になります。",
  },
  {
    slug: "osaka",
    name: "大阪",
    hub: "higashiosaka-minami",
    altHubs: ["kobe-nishi", "otsu"],
    note: "大阪方面の代表ICとして東大阪南IC（近畿自動車道）を使っています。神戸方面からは神戸西IC、滋賀方面からは大津ICも入口になります。",
  },
  {
    slug: "nagoya",
    name: "名古屋",
    hub: "nagoya",
    altHubs: ["gifu-hashima"],
    note: "名古屋ICは東名高速道路のICです。岐阜方面からは岐阜羽島IC（名神高速道路）が代表的な入口になります。",
  },
  {
    slug: "kyoto",
    name: "京都",
    hub: "kyoto-minami",
    altHubs: ["otsu"],
    note: "京都南ICは名神高速道路のICです。滋賀方面からは大津ICも入口になります。",
  },
]

export type CityPair = { slug: string; from: string; to: string }

export const cityPairs: CityPair[] = [
  { slug: "tokyo-osaka", from: "tokyo", to: "osaka" },
  { slug: "tokyo-nagoya", from: "tokyo", to: "nagoya" },
  { slug: "tokyo-kyoto", from: "tokyo", to: "kyoto" },
  { slug: "nagoya-osaka", from: "nagoya", to: "osaka" },
]

export const cityBySlug = new Map(cities.map((c) => [c.slug, c]))
export const cityPairBySlug = new Map(cityPairs.map((c) => [c.slug, c]))
