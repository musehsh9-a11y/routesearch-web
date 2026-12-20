import { Car, ChevronDown, Fuel, Route, Users } from "lucide-react"

import Calculator from "@/components/calculator"
import { ListRow, SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import Link from "next/link"
import { cityName, hubs, pairKey, pairs, routeHref, yen } from "@/lib/pairs"
import { guides } from "@/lib/guides"
import { cities, cityBySlug, cityPairs } from "@/lib/cities"
import { SITE_URL } from "./layout"

const FAQS = [
  {
    q: "高速料金はどうやって計算していますか？",
    a: "出発地・到着地（地名・施設名・IC名で検索でき、最寄りICから計算します）・車種・出発日時をもとに、高速道路の料金データを参照してETC料金と通常料金を計算します。深夜割引（0時〜4時）や休日割引が適用される時間帯は、割引後のETC料金を表示します。",
  },
  {
    q: "ETC料金と通常料金の違いは何ですか？",
    a: "ETC料金はETC車載器を使って支払う場合の料金、通常料金は現金やクレジットカードで支払う場合の料金です。区間によってはETC割引や深夜・休日割引でETCの方が安くなります。",
  },
  {
    q: "深夜割引・休日割引はいつ適用されますか？",
    a: "深夜割引は毎日0時から4時の間に高速道路を走行した場合、休日割引は土日祝日に地方部の高速道路を走行した場合に、ETC料金が30%割引になります。出発日時を指定すると適用可否を判定します。",
  },
  {
    q: "ガソリン代はどう計算していますか？",
    a: "高速道路の走行距離を燃費（km/L）で割り、ガソリン価格（円/L）を掛けて計算します。燃費とガソリン価格は自由に変更できます。",
  },
  {
    q: "経由地を指定できますか？",
    a: "はい。「経由地を追加」から経由ICを指定でき、出発→経由→到着の2区間の料金を合計して表示します。",
  },
  {
    q: "対応している車種を教えてください。",
    a: "軽自動車、普通車、中型車、大型車、特大車の5区分に対応しています。車種によって高速料金が変わります。",
  },
  {
    q: "表示される料金は正確ですか？",
    a: "公式料金データをもとに計算していますが、実際の料金は走行経路や時間帯、割引の適用条件によって変わる場合があります。目安としてご利用いただき、正確な料金は各道路事業者の公式情報をご確認ください。",
  },
]

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: "高速料金計算",
      description:
        "ETC料金・通常料金・深夜割引・休日割引、ガソリン代、割り勘までまとめて計算できる高速料金計算ツール",
      inLanguage: "ja",
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: "高速料金計算",
      url: `${SITE_URL}/`,
      applicationCategory: "TravelApplication",
      operatingSystem: "Web",
      inLanguage: "ja",
      offers: { "@type": "Offer", price: "0", priceCurrency: "JPY" },
      featureList: [
        "ETC料金・通常料金の計算",
        "深夜割引・休日割引の判定",
        "経由地指定",
        "車種別料金（軽自動車〜特大車）",
        "ガソリン代の計算",
        "人数割り勘の計算",
      ],
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      mainEntity: FAQS.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ],
}

const FEATURES = [
  {
    icon: Route,
    title: "ETCも通常もひと目で",
    body: "ETC・ETC2.0・通常料金をタブで切り替えて比較。深夜割引・休日割引が効く時間帯は割引後の料金を表示します。",
  },
  {
    icon: Fuel,
    title: "ガソリン代まで合計",
    body: "距離と燃費、ガソリン価格から燃料代を計算し、高速料金と合わせたドライブの総額が分かります。",
  },
  {
    icon: Users,
    title: "割り勘もその場で",
    body: "人数を入れれば一人あたりの金額を自動計算。友達とのドライブ費用の精算に便利です。",
  },
  {
    icon: Car,
    title: "車種・経由地に対応",
    body: "軽自動車から特大車まで5区分、経由ICの指定にも対応。出発日時で割引判定も変わります。",
  },
]

export default function Page() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 pb-12 pt-6">
        <Calculator />

        <section aria-labelledby="features" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="features">このツールの特徴</span>
          </SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <article
                key={f.title}
                className="rounded-md border border-slate-200 bg-white px-4 py-4"
              >
                <f.icon className="size-6 text-primary" />
                <h3 className="mt-2 text-[15px] font-bold text-slate-800">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="howto" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="howto">使い方</span>
          </SectionTitle>
          <ol className="grid gap-3 md:grid-cols-3">
            {[
              [
                "出発地・到着地を選ぶ",
                "地名・施設名・IC名を入力して候補から選びます。地名の場合は最寄りICから自動で計算します。経由地も追加できます。",
              ],
              [
                "車種と出発日時を選ぶ",
                "深夜割引（0〜4時）や休日割引は出発日時で判定します。燃費・ガソリン価格・人数も変更できます。",
              ],
              [
                "「料金を計算する」を押す",
                "ETC／ETC2.0／通常の料金、距離、所要時間の目安、ガソリン代、合計、一人あたりが表示されます。",
              ],
            ].map(([title, body], i) => (
              <li key={title} className="rounded-md border border-slate-200 bg-white px-4 py-4">
                <span className="flex size-7 items-center justify-center rounded-full bg-[#0f2a52] text-[13px] font-bold text-white">
                  {i + 1}
                </span>
                <strong className="mt-2 block text-[15px] font-bold text-slate-800">
                  {title}
                </strong>
                <span className="mt-1 block text-sm leading-relaxed text-slate-600">{body}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="discount" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="discount">ETC割引について</span>
          </SectionTitle>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-bold text-slate-700">割引</th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-bold text-slate-700">対象時間</th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-bold text-slate-700">割引率</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="px-4 py-3 text-left font-bold text-slate-800">深夜割引</th>
                  <td className="px-4 py-3 text-slate-600">毎日0時〜4時に高速道路を走行</td>
                  <td className="px-4 py-3 font-bold tabular-nums text-slate-800">ETC料金の30%OFF</td>
                </tr>
                <tr>
                  <th scope="row" className="px-4 py-3 text-left font-bold text-slate-800">休日割引</th>
                  <td className="px-4 py-3 text-slate-600">土日祝日に地方部の高速道路を走行</td>
                  <td className="px-4 py-3 font-bold tabular-nums text-slate-800">ETC料金の30%OFF</td>
                </tr>
              </tbody>
            </table>
            <p className="border-t border-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-600">
              出発日時を変えて検索すると、割引が適用されるかどうかをその場で確認できます。
              長距離ドライブでは出発時間をずらすだけで数千円変わることもあります。
            </p>
          </div>
        </section>

        <section aria-labelledby="city-list" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="city-list">都市別の高速料金</span>
          </SectionTitle>
          <p className="text-sm leading-relaxed text-slate-600">
            東京・大阪・名古屋・京都から車で行くといくらかかるか、往復・ガソリン代込み・割り勘までまとめています。
          </p>
          <div className="grid overflow-hidden rounded-md border border-slate-200 bg-white sm:grid-cols-2">
            {cities.map((c) => (
              <div key={c.slug} className="border-b border-slate-100">
                <ListRow href={`/city/${c.slug}/`} title={`${c.name}発 高速料金一覧`} sub="行き先別・往復合計・割り勘" />
              </div>
            ))}
            {cityPairs.map((c) => (
              <div key={c.slug} className="border-b border-slate-100">
                <ListRow
                  href={`/city/${c.slug}/`}
                  title={`${cityBySlug.get(c.from)?.name}〜${cityBySlug.get(c.to)?.name} 高速料金`}
                  sub="車で行くといくら？往復・ガソリン代込み"
                />
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="ic-list" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="ic-list">主要ICの高速料金一覧</span>
          </SectionTitle>
          <p className="text-sm leading-relaxed text-slate-600">
            全国の主要インターチェンジから、主要ICまでのETC料金・通常料金を一覧で確認できます。
          </p>
          <div className="grid overflow-hidden rounded-md border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-3">
            {hubs.map((h) => (
              <div key={h.slug} className="border-b border-slate-100 lg:border-r">
                <ListRow href={`/ic/${h.slug}/`} title={`${h.name}IC`} sub={h.route_name} />
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="popular" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="popular">人気区間の高速料金</span>
          </SectionTitle>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full border-collapse text-sm">
              <tbody>
                {[
                  ["tokyo", "nagoya"],
                  ["tokyo", "kyoto-minami"],
                  ["tokyo", "higashiosaka-minami"],
                  ["tokyo", "sendai-miyagi"],
                  ["nagoya", "kyoto-minami"],
                  ["tokyo", "shizuoka"],
                  ["nagoya", "higashiosaka-minami"],
                  ["tokyo", "fukuoka"],
                  ["tokyo", "hiroshima"],
                  ["tokyo", "kanazawa-nishi"],
                  ["tokyo", "niigata-chuo"],
                  ["tokyo", "nagano"],
                  ["higashiosaka-minami", "hiroshima"],
                  ["higashiosaka-minami", "fukuoka"],
                  ["fukuoka", "kumamoto"],
                  ["fukuoka", "kagoshima"],
                  ["sapporo-minami", "asahikawa-takasu"],
                  ["matsuyama", "takamatsu-chuo"],
                ]
                  .filter(([f, t]) => pairs[pairKey(f, t)])
                  .map(([f, t]) => {
                    const from = hubs.find((h) => h.slug === f)!
                    const to = hubs.find((h) => h.slug === t)!
                    const data = pairs[pairKey(f, t)]
                    return (
                      <tr key={`${f}-${t}`} className="border-b border-slate-100 last:border-b-0 hover:bg-blue-50/60">
                        <td className="px-4 py-2.5">
                          <Link href={routeHref(from, to)} prefetch={false} className="font-bold text-primary hover:underline">
                            {cityName(from)}から{cityName(to)}の高速料金
                          </Link>
                          <span className="ml-2 text-xs text-slate-500">{from.name}IC→{to.name}IC</span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                          ETC {yen(data?.fares.etc)}
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="guide" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="guide">ETC割引・高速料金の解説記事</span>
          </SectionTitle>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-md border border-slate-200 bg-white">
            {guides.map((g) => (
              <Link key={g.slug} href={`/guide/${g.slug}/`} className="block px-4 py-3.5 transition-colors hover:bg-blue-50/60">
                <span className="block text-[15px] font-bold text-slate-800">{g.title}</span>
                <span className="mt-0.5 block text-sm text-slate-600">{g.description}</span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="faq" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="faq">よくある質問</span>
          </SectionTitle>
          <div className="divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-200 bg-white">
            {FAQS.map((f) => (
              <details key={f.q} className="group px-4 py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-bold text-slate-800 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown className="size-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
