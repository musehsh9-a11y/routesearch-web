import type { Metadata } from "next"
import { Suspense } from "react"

import BikePlanner from "@/components/bike-planner"
import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import { Skeleton } from "@/components/ui/skeleton"
import { COURSES } from "@/lib/bike"

export const metadata: Metadata = {
  title: "バイク高速割引プランナー｜ツーリングプラン・二輪車定率割引・休日割引を比較",
  description:
    "日程と行き先を入れるだけで、ツーリングプラン（定額乗り放題）・二輪車定率割引（37.5%引き）・休日割引のどれが一番安いかを行程全体で比べられる無料ツールです。2026年版全22コース対応。",
  // ローカル確認中のため検索公開しない。公開時に外す。
  robots: { index: false, follow: true },
}

const yen = (v: number) => `${v.toLocaleString("ja-JP")}円`

export default function Page() {
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} appStrip={false} />
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 pb-12 pt-6">
        <Suspense
          fallback={
            <div className="flex flex-col gap-4" aria-busy="true">
              <Skeleton className="h-96 rounded-md" />
            </div>
          }
        >
          <BikePlanner />
        </Suspense>

        <section aria-labelledby="bike-howto" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="bike-howto">3つの割引の違い</span>
          </SectionTitle>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-bold text-slate-700">割引</th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-bold text-slate-700">内容</th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-bold text-slate-700">申込</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="w-28 px-4 py-3 text-left align-top font-bold text-slate-800">ツーリングプラン</th>
                  <td className="px-4 py-3 text-slate-600">
                    対象エリア内が2〜3日間定額で乗り降り自由（2026年は全22コース、2,000円〜6,100円）。
                    エリア外の走行は別途料金で、入口・出口ともエリア外の走行には使えません。
                  </td>
                  <td className="px-4 py-3 text-slate-600">必要（ドラ割・速旅・みち旅）</td>
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="w-28 px-4 py-3 text-left align-top font-bold text-slate-800">二輪車定率割引</th>
                  <td className="px-4 py-3 text-slate-600">
                    土日祝に1回の走行が80kmを超えると37.5%引き（2026年4/4〜11/29）。
                    途中でICを降りると走行が分かれ、1日の合計では判定されません。
                  </td>
                  <td className="px-4 py-3 text-slate-600">必要（速旅）</td>
                </tr>
                <tr>
                  <th scope="row" className="w-28 px-4 py-3 text-left align-top font-bold text-slate-800">休日割引</th>
                  <td className="px-4 py-3 text-slate-600">
                    土日祝の地方部区間が30%引き。距離の条件はありませんが、GW・お盆などの適用除外日があります。
                  </td>
                  <td className="px-4 py-3 text-slate-600">不要</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="bike-courses" className="flex flex-col gap-3">
          <SectionTitle>
            <span id="bike-courses">ツーリングプラン2026 全22コース</span>
          </SectionTitle>
          <div className="grid overflow-hidden rounded-md border border-slate-200 bg-white sm:grid-cols-2">
            {COURSES.map((c) => (
              <div
                key={c.id}
                className="flex items-baseline justify-between gap-3 border-b border-slate-100 px-4 py-3"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-bold text-slate-800">
                    {c.name}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {c.region}・{c.days}日間・{c.operator}
                  </span>
                </span>
                <span className="shrink-0 font-bold tabular-nums text-slate-900">
                  {yen(c.price)}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            実施期間は2026年4月1日〜11月30日（北海道の2コースは10月31日まで）。
            対象エリアの詳細と申込は各社の公式サイト（ドラ割・速旅・みち旅）でご確認ください。
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
