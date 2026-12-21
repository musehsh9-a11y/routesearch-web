import type { Metadata } from "next"
import Link from "next/link"

import { SiteFooter, SiteHeader } from "@/components/site-shell"
import { pairsFetchedDate } from "@/lib/pairs"

export const metadata: Metadata = {
  title: "運営者情報・出典・免責事項",
  description:
    "高速料金計算の運営者情報、料金データの出典と算出方法、免責事項について説明します。",
  alternates: { canonical: "/about/" },
}

export default function AboutPage() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} appStrip={false} />
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-12 pt-5 text-sm leading-relaxed text-slate-700">
        <h1 className="border-l-4 border-primary pl-2.5 text-xl font-bold text-[#0f2a52]">
          運営者情報・出典・免責事項
        </h1>
        <section className="flex flex-col gap-2">
          <h2 className="font-bold text-slate-900">運営者</h2>
          <p>
            本サイト「高速料金計算」は個人が運営しています。iPhoneアプリ「高速料金計算」と同じ料金計算を、
            Webブラウザから使えるようにしたものです。
          </p>
          <p>
            お問い合わせ・料金の誤りのご指摘は
            <a href="mailto:support@kosoku-ryokin.com" className="font-bold text-primary hover:underline">
              support@kosoku-ryokin.com
            </a>
            までお願いします。有料APIの販売条件は
            <Link href="/legal/tokushoho/" className="font-bold text-primary hover:underline">
              特定商取引法に基づく表記
            </Link>
            をご覧ください。
          </p>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-bold text-slate-900">料金データの出典と算出方法</h2>
          <p>
            表示される高速料金は、NEXCO各社・首都高速・阪神高速・本州四国連絡高速道路などの
            各道路事業者が公表する料金データをもとに、走行経路と車種区分から算出しています。
            地方の有料道路は計算の対象外です。
          </p>
          <p>
            区間ページの料金は普通車で計算した値です。
            {pairsFetchedDate && <>料金データ更新日：{pairsFetchedDate}。</>}
            ガソリン代は距離・燃費・ガソリン価格からの概算、所要時間は距離からの概算で、
            休憩時間や渋滞は含みません。
          </p>
          <p>
            地名検索にはOpenStreetMap（Nominatim）を利用しています。© OpenStreetMap contributors
          </p>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-bold text-slate-900">免責事項</h2>
          <p>
            本サイトの料金・距離・所要時間は目安です。実際の料金は走行経路、時間帯、
            割引の適用条件などによって変わる場合があります。本サイトの情報を利用したことによる
            損害について、運営者は責任を負いません。正確な情報は各道路事業者の公式サイトをご確認ください。
          </p>
        </section>
        <p>
          <Link href="/" className="font-bold text-primary hover:underline">
            高速料金を計算する
          </Link>
          {" ／ "}
          <Link href="/privacy/" className="font-bold text-primary hover:underline">
            プライバシーポリシー
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
