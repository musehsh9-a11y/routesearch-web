import type { Metadata } from "next"
import Link from "next/link"

import { SiteFooter, SiteHeader } from "@/components/site-shell"
import { WidgetPreview, WidgetSnippet } from "@/components/widget-embed"

export const metadata: Metadata = {
  title: "高速料金計算ウィジェット（無料で埋め込み）",
  description:
    "ブログやサイトに貼れる高速料金計算ウィジェット。設置コードを貼るだけで、出発地と目的地から高速料金（通常・ETC・深夜割引）を計算できるミニ計算機を無料で設置できます。",
  alternates: { canonical: "/widget/" },
}

export default function WidgetPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader />
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-12 pt-5 text-sm leading-relaxed text-slate-700">
        <h1 className="border-l-4 border-primary pl-2.5 text-xl font-extrabold text-[#0f2a52]">
          高速料金計算ウィジェット
        </h1>
        <p>
          あなたのブログやサイトに、高速料金のミニ計算機を無料で埋め込めます。
          旅行記やドライブ記事に貼っておくと、読者がその場で料金を確認できます。
          登録やAPIキーは不要です。
        </p>

        <section className="flex flex-col gap-3">
          <h2 className="font-bold text-slate-900">プレビュー</h2>
          <WidgetPreview />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-bold text-slate-900">設置方法</h2>
          <p>表示したい場所に、次のコードを貼るだけです。</p>
          <WidgetSnippet />
          <p>
            出発地・目的地の初期値を入れたい場合は、divに
            <code className="mx-1 rounded bg-slate-200 px-1 py-0.5 text-xs">
              data-from=&quot;東京駅&quot; data-to=&quot;大阪駅&quot;
            </code>
            のように属性を追加してください（地名・IC名どちらでも可）。
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-bold text-slate-900">注意事項</h2>
          <ul className="list-disc pl-5">
            <li>表示される料金は目安です。実際の料金は走行経路や時間帯で変わる場合があります。</li>
            <li>ウィジェット内の「高速料金計算」リンクは削除しないでください。</li>
            <li>
              プログラムから料金を取得したい場合は
              <Link href="/developers/" className="font-bold text-primary hover:underline">
                高速料金API
              </Link>
              をご利用ください。
            </li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
