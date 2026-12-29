import type { Metadata } from "next"
import Link from "next/link"

import { SiteFooter, SiteHeader } from "@/components/site-shell"

export const metadata: Metadata = {
  title: "プライバシーポリシー",
  description:
    "高速料金計算におけるアクセス解析（Googleアナリティクス）などの外部送信に関する説明です。",
  alternates: { canonical: "/privacy/" },
}

export default function PrivacyPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader />
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-12 pt-5 text-sm leading-relaxed text-slate-700">
        <h1 className="border-l-4 border-primary pl-2.5 text-xl font-extrabold text-[#0f2a52]">
          プライバシーポリシー
        </h1>
        <section className="flex flex-col gap-2">
          <h2 className="font-bold text-slate-900">アクセス解析について</h2>
          <p>
            本サイトでは、利用状況の把握と改善のため、Google
            LLCが提供するGoogleアナリティクス（GA4）を利用する場合があります。
            GoogleアナリティクスはCookie等を用いて、閲覧ページ、利用環境などの情報を収集します。
            収集された情報はGoogle LLCへ送信され、同社のプライバシーポリシーに基づいて管理されます。
            個人を特定する情報は収集しません。
          </p>
          <p>
            Cookieの無効化はブラウザの設定から行えます。Googleアナリティクスによる情報収集を停止したい場合は、
            Googleが提供するオプトアウトアドオンも利用できます。
          </p>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-bold text-slate-900">地名検索について</h2>
          <p>
            地名検索にはOpenStreetMap（Nominatim）を利用しています。検索時に入力された地名は、
            候補表示のため同サービスへ送信されます。
          </p>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-bold text-slate-900">
            アプリ「高速道路情報マップ」について
          </h2>
          <p>
            位置情報は端末内でのみ利用し、送信・保存しません。
            通知の配信のため、通知トークンと登録した区間をサーバーに保存します。
            個人を特定する情報は含みません。
            アプリ内のWeb表示では、利用状況の把握のためGoogleアナリティクスを利用する場合があります。
          </p>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-bold text-slate-900">料金情報について</h2>
          <p>
            表示される料金・距離・所要時間は目安です。正確な情報は各道路事業者の公式サイトをご確認ください。
          </p>
        </section>
        <p>
          <Link href="/" className="font-bold text-primary hover:underline">
            高速料金を計算する
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
