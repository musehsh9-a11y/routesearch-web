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
    <div className="min-h-svh bg-[#f7f8fa]">
      <SiteHeader showAppBanner={false} appStrip={false} />
      <main className="mx-auto max-w-5xl px-4 pb-12 pt-6">
        <Suspense
          fallback={
            <div className="flex flex-col gap-4" aria-busy="true">
              <Skeleton className="h-10 w-40 rounded-md" />
              <Skeleton className="h-14 rounded-md" />
              <Skeleton className="h-28 rounded-md" />
              <Skeleton className="h-24 rounded-md" />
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
