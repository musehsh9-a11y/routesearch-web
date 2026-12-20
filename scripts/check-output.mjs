// ビルド後のHTML検査。テンプレート変数の展開漏れ等が1件でもあればビルドを止める。
import fs from "node:fs"
import path from "node:path"

const OUT = "out"
const pairs = JSON.parse(fs.readFileSync("data/pairs.json", "utf8")).pairs
const expectedRoutes = Object.values(pairs).filter(
  (v) => v && v.fares.etc != null,
).length
const errors = []
const walk = (d, acc = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    e.isDirectory() ? walk(p, acc) : e.name === "index.html" && acc.push(p)
  }
  return acc
}
const strip = (h) =>
  h
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
const BAD = [/\{[A-Za-z_][A-Za-z0-9_]*\}/, /undefined/, /NaN/, /\[object Object\]/]
const CONTENT = /^(route|ic|city|guide|about)(\/|$)/
let routes = 0
for (const f of walk(OUT)) {
  const rel = path.relative(OUT, path.dirname(f)).split(path.sep).join("/")
  if (/^(_next|_not-found|404)/.test(rel)) continue
  const html = fs.readFileSync(f, "utf8")
  const main = html.match(/<main[\s\S]*?<\/main>/)?.[0]
  if (!main) {
    if (rel) errors.push(`${rel}: <main> なし`)
    continue
  }
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? ""
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ""
  const targets = [["title", title], ["description", desc]]
  if (rel === "" || CONTENT.test(rel)) targets.push(["main", strip(main)])
  for (const [label, s] of targets)
    for (const re of BAD) {
      const m = s.match(re)
      if (m) errors.push(`${rel}: ${label} に「${m[0]}」`)
    }
  if (/—/.test(title + desc)) errors.push(`${rel}: title/description に「—」`)
  if (rel && CONTENT.test(rel) && (main.match(/<h1[\s>]/g) ?? []).length !== 1)
    errors.push(`${rel}: h1 が1つではない`)
  if (rel.startsWith("route/")) routes++
}
if (routes !== expectedRoutes)
  errors.push(`route ページ数 ${routes} ≠ 期待 ${expectedRoutes}`)
for (const f of ["sitemap.xml", "sitemaps/route.xml"])
  if (!fs.existsSync(path.join(OUT, f))) errors.push(`${f} がない`)
if (errors.length) {
  console.error(errors.slice(0, 50).join("\n") + `\n… ${errors.length} 件`)
  process.exit(1)
}
console.log(`check-output: OK (route ${routes})`)
