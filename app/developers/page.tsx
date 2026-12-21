import type { Metadata } from "next"
import Link from "next/link"

import { SiteFooter, SiteHeader } from "@/components/site-shell"
import { ApiSignup } from "@/components/api-signup"

export const metadata: Metadata = {
  title: "高速料金API",
  description:
    "出発地と目的地の緯度経度から高速道路のETC料金・通常料金・深夜割引・休日割引、距離、経路内訳を返す高速料金API。料金プランとドキュメントを公開しています。",
  alternates: { canonical: "/developers/" },
}

const PLANS = [
  {
    name: "Free",
    price: "無料",
    quota: "5,000回/月",
    rate: "60回/分",
    overage: "上限で停止（超過課金なし）",
    note: "動作確認・個人開発向け。商用利用は不可です。",
  },
  {
    name: "Standard",
    price: "月額980円",
    quota: "150,000回/月",
    rate: "600回/分",
    overage: "上限で停止（超過課金なし）",
    note: "業務システム・配車／経費精算の組み込み向け。",
  },
  {
    name: "Pro",
    price: "月額4,980円",
    quota: "1,000,000回/月",
    rate: "2,000回/分",
    overage: "超過分 0.01円/回（任意設定）",
    note: "大量リクエスト・IP制限などの相談可。",
  },
]

const FEATURES = [
  {
    title: "料金は割引込みで返す",
    body: "通常料金、ETC料金、深夜割引、休日割引に加え、出発日時に対して実際に適用されるETC料金とその根拠を返します。",
  },
  {
    title: "5車種に対応",
    body: "軽自動車、普通車、中型車、大型車、特大車。物流・商用車の料金計算にも使えます。",
  },
  {
    title: "経路の内訳つき",
    body: "距離だけでなく、道路ごとの距離と料金配分、通過ICの一覧も返します。請求根拠の説明に使えます。",
  },
  {
    title: "IC検索も同じキーで",
    body: "IC名のあいまい検索エンドポイントで、利用者の入力からICを特定してそのまま料金計算につなげられます。",
  },
]

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebAPI",
  name: "高速料金API",
  description:
    "出発地と目的地の緯度経度から高速道路のETC料金・通常料金・深夜割引・休日割引、距離、経路内訳を返すAPI。",
  url: "https://kosoku-ryokin.com/developers/",
  documentation: "https://kosoku-ryokin.com/developers/docs/",
  provider: {
    "@type": "Person",
    name: "平井悠貴",
  },
  offers: [
    {
      "@type": "Offer",
      name: "Free",
      price: "0",
      priceCurrency: "JPY",
      description: "5,000回/月まで無料。商用利用は不可。",
    },
    {
      "@type": "Offer",
      name: "Standard",
      price: "980",
      priceCurrency: "JPY",
      description: "月額980円（税込）で150,000回/月。商用利用可。",
    },
    {
      "@type": "Offer",
      name: "Pro",
      price: "4980",
      priceCurrency: "JPY",
      description: "月額4,980円（税込）で1,000,000回/月。商用利用可。",
    },
  ],
}

export default function DevelopersPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader showAppBanner={false} appStrip={false} />
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 pb-14 pt-8 text-sm leading-relaxed text-slate-700">
        <section className="flex flex-col gap-3">
          <p className="w-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            提供中
          </p>
          <h1 className="text-2xl font-extrabold leading-snug text-[#0f2a52] sm:text-3xl">
            高速料金API
          </h1>
          <p className="max-w-3xl">
            出発地と目的地の緯度経度を渡すだけで、高速道路のETC料金、通常料金、
            深夜割引、休日割引、距離、経路内訳をJSONで返すAPIです。
            本サイトとiPhoneアプリ「高速料金計算」で使っている計算エンジンを、
            そのまま外部サービスから呼べる形で提供しています。
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/developers/docs/"
              className="rounded-lg bg-[#0f2a52] px-5 py-2.5 font-bold text-white transition-opacity hover:opacity-85"
            >
              APIドキュメントを見る
            </Link>
            <a
              href="mailto:support@kosoku-ryokin.com?subject=%E9%AB%98%E9%80%9F%E6%96%99%E9%87%91API%E3%81%AE%E7%9B%B8%E8%AB%87"
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 font-bold text-[#0f2a52] transition-colors hover:bg-slate-50"
            >
              相談・問い合わせ（メール）
            </a>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-[#0f2a52] p-4 text-xs leading-relaxed text-slate-100">
            {`curl "https://kosoku-ryokin.com/api/v1/fare?from=35.6812,139.7671&to=34.7025,135.4959" \\
  -H "Authorization: Bearer kr_live_..."`}
          </pre>
          <p className="text-xs text-slate-500">
            ※APIキーは下のフォームから発行できます。ドキュメントのプレイグラウンドではキーなしで試せます。
          </p>
          <p className="rounded-lg border border-slate-200 bg-white p-4">
            <span className="font-bold text-slate-900">AIに渡す用：</span>
            ChatGPTやClaudeに仕様を渡してコードを書かせる場合は、
            <a href="/llms.txt" className="font-bold text-primary hover:underline">
              llms.txt
            </a>
            （仕様まとめ）と
            <a href="/openapi.json" className="font-bold text-primary hover:underline">
              openapi.json
            </a>
            （OpenAPI 3.1、ChatGPTのActions／GPTsにそのままインポート可）をどうぞ。
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="border-l-4 border-primary pl-2.5 text-lg font-extrabold text-[#0f2a52]">
            できること
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded-lg border border-slate-200 bg-white p-4"
              >
                <h3 className="font-bold text-slate-900">{f.title}</h3>
                <p className="mt-1">{f.body}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            対象はNEXCO各社・首都高速・阪神高速・本州四国連絡高速道路など。
            料金は各道路事業者が公表する料金データをもとに算出した目安で、
            実際の料金と異なる場合があります。
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="border-l-4 border-primary pl-2.5 text-lg font-extrabold text-[#0f2a52]">
            MCPサーバー（Claude / Cursorから直接使う）
          </h2>
          <p>
            リモートMCPサーバーを公開しています。ClaudeやCursorに接続すると、
            「東京駅から大阪駅までの高速料金は？」と聞くだけで料金計算ツールが呼ばれます。
            エンドポイントは
            <code className="rounded bg-slate-200 px-1.5 py-0.5 text-[13px]">https://kosoku-ryokin.com/mcp</code>
            （Streamable HTTP）です。
          </p>
          <p className="font-bold text-slate-900">Claude Code</p>
          <pre className="overflow-x-auto rounded-lg bg-[#0f2a52] p-4 text-xs leading-relaxed text-slate-100">
            {`claude mcp add --transport http kosoku-ryokin https://kosoku-ryokin.com/mcp \\
  --header "Authorization: Bearer kr_live_..."`}
          </pre>
          <p className="font-bold text-slate-900">Cursor（mcp.json）</p>
          <pre className="overflow-x-auto rounded-lg bg-[#0f2a52] p-4 text-xs leading-relaxed text-slate-100">
            {`{
  "mcpServers": {
    "kosoku-ryokin": {
      "url": "https://kosoku-ryokin.com/mcp",
      "headers": { "Authorization": "Bearer kr_live_..." }
    }
  }
}`}
          </pre>
          <p>
            <span className="font-bold text-slate-900">claude.ai：</span>
            設定 → コネクタ → カスタムコネクタを追加、で上記URLを入力してください。
          </p>
          <ul className="list-disc pl-5 text-xs text-slate-500">
            <li>APIキーなしでも接続でき、お試しとして5回/分まで使えます。</li>
            <li>APIキーをAuthorizationヘッダーで渡すと、契約プランの上限（Freeは5,000回/月）で使えます。キーありの利用はREST APIと同じ利用量にカウントされます。</li>
            <li>ツールは料金計算（get_highway_toll）とIC検索（search_interchange）の2つです。</li>
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="border-l-4 border-primary pl-2.5 text-lg font-extrabold text-[#0f2a52]">
            料金プラン
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {PLANS.map((p) => (
              <div
                key={p.name}
                className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-4"
              >
                <h3 className="font-extrabold text-[#0f2a52]">{p.name}</h3>
                <p className="text-xl font-extrabold text-slate-900">{p.price}</p>
                <ul className="flex flex-col gap-1 text-[13px]">
                  <li>リクエスト上限：{p.quota}</li>
                  <li>レート制限：{p.rate}</li>
                  <li>{p.overage}</li>
                </ul>
                <p className="mt-auto text-xs text-slate-500">{p.note}</p>
              </div>
            ))}
          </div>
          <ul className="list-disc pl-5 text-xs text-slate-500">
            <li>価格はすべて税込です。有料プランでは商用利用が可能です。</li>
            <li>月1,000,000回を超える利用は個別相談です。</li>
            <li>超過課金はProプランのみで、初期状態はオフ（上限到達で停止）。有効化をご希望の場合はお問い合わせください。他のプランは上限で停止し、超過分は請求しません。</li>
            <li>決済はクレジットカード（Stripe）です。下のフォームからメールアドレスを登録すると、APIキーを発行できます。</li>
          </ul>
          <ApiSignup />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="border-l-4 border-primary pl-2.5 text-lg font-extrabold text-[#0f2a52]">
            想定用途
          </h2>
          <ul className="list-disc pl-5">
            <li>物流・配送の配車計画、高速代の見積もり自動化</li>
            <li>出張・営業の交通費／経費精算の自動計算</li>
            <li>旅行・ドライブ系アプリやサイトへの料金表示の組み込み</li>
            <li>社内システムでの区間別コスト集計</li>
          </ul>
          <p>
            仕様の詳細は
            <Link href="/developers/docs/" className="font-bold text-primary hover:underline">
              APIドキュメント
            </Link>
            をご覧ください。利用量や用途が決まっている場合は、相談・問い合わせのメールでお知らせください。
          </p>
          <p>
            <Link href="/legal/terms/" className="font-bold text-primary hover:underline">
              利用規約
            </Link>
            {" ／ "}
            <Link href="/legal/tokushoho/" className="font-bold text-primary hover:underline">
              特定商取引法に基づく表記
            </Link>
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
