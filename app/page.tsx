import { Car, Clock3, Fuel, PiggyBank, Route, Users } from "lucide-react"

import Calculator from "@/components/calculator"
import Link from "next/link"
import { hubs } from "@/lib/pairs"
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
    <div className="min-h-svh bg-gradient-to-b from-primary/[0.07] via-background to-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="高速料金計算のアプリアイコン" width={40} height={40} className="size-10 rounded-xl" />
          <div>
            <div className="font-extrabold leading-tight">高速料金計算</div>
            <div className="text-xs text-muted-foreground">
              ETC・通常・割引・ガソリン代をまとめて
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-6 sm:py-10">
        <section className="flex flex-col gap-3 text-center">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            高速料金を、かんたん計算。
          </h1>
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            出発ICと到着ICを選ぶだけで、ETC料金・通常料金・深夜割引・休日割引に加えて、
            ガソリン代と合計、一人あたりの割り勘までまとめて分かります。
          </p>
        </section>

        <Calculator />

        <section aria-labelledby="features" className="flex flex-col gap-4">
          <h2 id="features" className="text-xl font-extrabold">
            このツールの特徴
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <article key={f.title} className="rounded-2xl border bg-card p-5">
                <f.icon className="text-primary" />
                <h3 className="mt-3 font-bold">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="howto" className="flex flex-col gap-4">
          <h2 id="howto" className="flex items-center gap-2 text-xl font-extrabold">
            <Clock3 className="text-primary" /> 使い方
          </h2>
          <ol className="flex flex-col gap-3 text-sm leading-relaxed">
            <li className="rounded-2xl border bg-card p-4">
              <strong>1. 出発IC・到着ICを選ぶ</strong>
              <span className="mt-1 block text-muted-foreground">
                IC名を入力すると候補が出ます。経由地がある場合は「経由地を追加」から指定できます。
              </span>
            </li>
            <li className="rounded-2xl border bg-card p-4">
              <strong>2. 車種と出発日時を選ぶ</strong>
              <span className="mt-1 block text-muted-foreground">
                深夜割引（0〜4時）や休日割引は出発日時で判定します。燃費・ガソリン価格・人数も変更できます。
              </span>
            </li>
            <li className="rounded-2xl border bg-card p-4">
              <strong>3. 「料金を計算する」を押す</strong>
              <span className="mt-1 block text-muted-foreground">
                ETC／ETC2.0／通常の料金、距離、所要時間の目安、ガソリン代、合計、一人あたりが表示されます。
              </span>
            </li>
          </ol>
        </section>

        <section aria-labelledby="discount" className="flex flex-col gap-3">
          <h2 id="discount" className="flex items-center gap-2 text-xl font-extrabold">
            <PiggyBank className="text-primary" /> ETC割引について
          </h2>
          <div className="rounded-2xl border bg-card p-5 text-sm leading-relaxed text-muted-foreground">
            <p>
              <strong className="text-foreground">深夜割引</strong>は毎日0時から4時の間に高速道路を走行すると
              ETC料金が30%割引、<strong className="text-foreground">休日割引</strong>は土日祝日に地方部の高速道路を
              走行するとETC料金が30%割引になります。出発日時を変えて検索すると、割引が適用されるかどうかを
              その場で確認できます。長距離ドライブでは出発時間をずらすだけで数千円変わることもあります。
            </p>
          </div>
        </section>


        <section aria-labelledby="ic-list" className="flex flex-col gap-4">
          <h2 id="ic-list" className="text-xl font-extrabold">
            主要ICの高速料金一覧
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            全国の主要インターチェンジから、主要ICまでのETC料金・通常料金を一覧で確認できます。
          </p>
          <ul className="flex flex-wrap gap-2">
            {hubs.map((h) => (
              <li key={h.slug}>
                <Link
                  href={`/ic/${h.slug}/`}
                  className="inline-block rounded-full border bg-card px-3.5 py-1.5 text-sm font-medium hover:border-primary/40 hover:text-primary"
                >
                  {h.name}IC
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="faq" className="flex flex-col gap-4">
          <h2 id="faq" className="text-xl font-extrabold">
            よくある質問
          </h2>
          <div className="flex flex-col gap-2">
            {FAQS.map((f) => (
              <details key={f.q} className="rounded-2xl border bg-card px-5 py-4">
                <summary className="cursor-pointer font-bold">{f.q}</summary>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto max-w-3xl px-4 py-6 text-xs leading-relaxed text-muted-foreground">
          <p className="font-bold text-foreground">高速料金計算</p>
          <p className="mt-1">
            表示される料金・距離・所要時間は目安です。実際の料金は走行経路や割引の適用条件によって
            変わる場合があります。正確な情報は各道路事業者の公式サイトをご確認ください。
            地名検索にはOpenStreetMap（Nominatim）を利用しています。© OpenStreetMap contributors
          </p>
        </div>
      </footer>
    </div>
  )
}
