import type { Metadata } from "next"
import { Suspense } from "react"

import ResultSearchParams from "@/components/result-search-params"
import { SiteFooter, SiteHeader } from "@/components/site-shell"
import { Skeleton } from "@/components/ui/skeleton"

export const metadata: Metadata = {
  title: "計算結果",
  description:
    "高速道路のETC料金・通常料金、距離、ガソリン代、合計金額、一人あたりの割り勘の計算結果です。",
  robots: { index: false, follow: true },
}

export default function Page() {
  return (
    <div className="min-h-svh bg-[#f2f2f7]">
      <SiteHeader />
      <main className="mx-auto max-w-[680px] px-4 pb-8 pt-5">
        <Suspense
          fallback={
            <div className="flex flex-col gap-3" aria-busy="true">
              <Skeleton className="h-10 w-40 rounded-[20px] bg-white" />
              <Skeleton className="h-14 rounded-[20px] bg-white" />
              <Skeleton className="h-28 rounded-[20px] bg-white" />
              <Skeleton className="h-24 rounded-[20px] bg-white" />
            </div>
          }
        >
          <ResultSearchParams />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  )
}
