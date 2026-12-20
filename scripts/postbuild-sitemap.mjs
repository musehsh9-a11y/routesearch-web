// ビルド後のHTMLから sitemap（索引＋種別別）と lastmod を生成する。
// lastmod は <main> テキストのハッシュで「内容が変わった日」を管理する。
// npm run build の最後に自動実行される（package.json）。
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"

const OUT = "out"
const SITE = "https://kosoku-ryokin.com"
const MANIFEST = "data/lastmod.json"
const SKIP = /^(404|_next|_not-found|privacy|legal|result)(\/|$)/
const prev = fs.existsSync(MANIFEST)
  ? JSON.parse(fs.readFileSync(MANIFEST, "utf8"))
  : {}
const today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Tokyo",
}).format(new Date())

const textOf = (html) =>
  (html.match(/<main[\s\S]*?<\/main>/)?.[0] ?? html)
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\d{4}年\d{1,2}月\d{1,2}日時点/g, "")
    .replace(/\s+/g, " ")
    .trim()

const pages = []
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p)
    else if (e.name === "index.html") pages.push(p)
  }
}
walk(OUT)

const next = {}
const groups = {}
for (const f of pages) {
  const rel = path.relative(OUT, path.dirname(f)).split(path.sep).join("/")
  if (rel && SKIP.test(rel)) continue
  const html = fs.readFileSync(f, "utf8")
  if (/<meta name="robots" content="[^"]*noindex/.test(html)) continue
  const loc = rel ? `/${rel}/` : "/"
  const hash = crypto.createHash("sha1").update(textOf(html)).digest("hex")
  next[loc] = prev[loc]?.hash === hash ? prev[loc] : { hash, lastmod: today }
  const top = rel.split("/")[0]
  const g = ["route", "ic", "city", "guide"].includes(top) ? top : "misc"
  ;(groups[g] ??= []).push(loc)
}
fs.writeFileSync(MANIFEST, JSON.stringify(next))
fs.mkdirSync(`${OUT}/sitemaps`, { recursive: true })
const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
const index = []
for (const [g, locs] of Object.entries(groups)) {
  const urls = locs
    .sort()
    .map(
      (l) =>
        `<url><loc>${SITE}${l}</loc><lastmod>${next[l].lastmod}</lastmod></url>`,
    )
    .join("\n")
  fs.writeFileSync(
    `${OUT}/sitemaps/${g}.xml`,
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset ${NS}>\n${urls}\n</urlset>\n`,
  )
  index.push(
    `<sitemap><loc>${SITE}/sitemaps/${g}.xml</loc><lastmod>${locs.map((l) => next[l].lastmod).sort().at(-1)}</lastmod></sitemap>`,
  )
  console.log(`sitemap ${g}: ${locs.length}`)
}
fs.writeFileSync(
  `${OUT}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex ${NS}>\n${index.join("\n")}\n</sitemapindex>\n`,
)
