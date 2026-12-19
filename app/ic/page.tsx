import type { Metadata } from "next"
import Link from "next/link"

import { hubs } from "@/lib/pairs"

export const metadata: Metadata = {
  title: "IC一覧｜主要インターチェンジの高速料金",
  description:
    "全国の主要IC（インターチェンジ）ごとの高速料金一覧。ICを選ぶと、主要ICへのETC料金・通常料金・距離・所要時間を確認できます。",
  alternates: { canonical: "/ic/" },
  openGraph: {
    title: "IC一覧｜主要インターチェンジの高速料金",
    description:
      "全国の主要ICごとの高速料金一覧。ETC料金・通常料金・距離・所要時間を確認できます。",
    url: "/ic/",
    type: "website",
  },
}

export default function IcIndexPage() {
  const areas = [...new Set(hubs.map((h) => h.area))]
  return (
    <div className="min-h-svh bg-gradient-to-b from-primary/[0.07] via-background to-background">
      <header className="border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.png" alt="高速料金計算のアプリアイコン" width={40} height={40} className="size-10 rounded-xl" />
            <span>
              <span className="block font-extrabold leading-tight">高速料金計算</span>
              <span className="block text-xs text-muted-foreground">
                ETC・通常・割引・ガソリン代をまとめて
              </span>
            </span>
          </Link>
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-6 sm:py-10">
        <section className="flex flex-col gap-3">
          <h1 className="text-2xl font-extrabold sm:text-3xl">IC一覧</h1>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            全国の主要インターチェンジ（IC）ごとの高速料金一覧です。
            ICを選ぶと、主要ICへのETC料金・通常料金・距離・所要時間を確認できます。
          </p>
        </section>
        {areas.map((area) => (
          <section key={area} className="flex flex-col gap-3">
            <h2 className="text-lg font-extrabold">{area}</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {hubs
                .filter((h) => h.area === area)
                .map((h) => (
                  <li key={h.slug}>
                    <Link
                      href={`/ic/${h.slug}/`}
                      className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-sm hover:border-primary/40"
                    >
                      <span className="font-bold">{h.name}IC</span>
                      <span className="text-muted-foreground">{h.route_name}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  )
}
