import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight } from "lucide-react"

import { SITE_URL } from "@/app/layout"
import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import { cities, cityBySlug, cityPairBySlug, cityPairs } from "@/lib/cities"
import {
  gasolineYen,
  hubBySlug,
  hubs,
  kmText,
  pairKey,
  pairSlug,
  pairs,
  pairsFetchedAt,
  pairsFetchedDate,
  timeText,
  yen,
} from "@/lib/pairs"

export function generateStaticParams() {
  return [...cities.map((c) => ({ slug: c.slug })), ...cityPairs.map((c) => ({ slug: c.slug }))]
}

function totalOf(fromSlug: string, toSlug: string) {
  const data = pairs[pairKey(fromSlug, toSlug)]
  if (!data || data.fares.etc == null) return null
  return { data, total: data.fares.etc + (gasolineYen(data.distance_km) ?? 0) }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const pair = cityPairBySlug.get(slug)
  if (pair) {
    const from = cityBySlug.get(pair.from)!
    const to = cityBySlug.get(pair.to)!
    const main = totalOf(from.hub, to.hub)
    const title = `${from.name}〜${to.name} 高速料金｜車で行くといくら？往復・ガソリン代込みで計算`
    const description = `${from.name}から${to.name}までの高速料金は、代表IC（${hubBySlug.get(from.hub)?.name}IC→${hubBySlug.get(to.hub)?.name}IC）で普通車ETC${yen(main?.data.fares.etc)}、通常料金${yen(main?.data.fares.normal)}。ガソリン代込み合計は試算で約${yen(main?.total)}、往復約${yen(main ? main.total * 2 : null)}。深夜割引・休日割引の料金もまとめました。`
    return {
      title: { absolute: title },
      description,
      alternates: { canonical: `/city/${slug}/` },
      openGraph: { title, description, url: `/city/${slug}/`, type: "website", images: ["/opengraph-image"] },
      twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
    }
  }
  const city = cityBySlug.get(slug)
  if (!city) return {}
  const title = `${city.name}発 高速料金一覧｜行き先別のETC料金・往復合計・割り勘`
  const description = `${city.name}から車で高速道路を使う場合の行き先別料金一覧。代表IC（${hubBySlug.get(city.hub)?.name}IC）から主要ICまでのETC料金、ガソリン代込み合計、往復合計、4人割り勘の目安をまとめました。`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/city/${slug}/` },
    openGraph: { title, description, url: `/city/${slug}/`, type: "website", images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
  }
}

export default async function CityPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const pair = cityPairBySlug.get(slug)
  const city = cityBySlug.get(slug)
  if (!pair && !city) notFound()

  if (pair) {
    const from = cityBySlug.get(pair.from)!
    const to = cityBySlug.get(pair.to)!
    const fromHub = hubBySlug.get(from.hub)!
    const toHub = hubBySlug.get(to.hub)!
    const main = totalOf(from.hub, to.hub)
    if (!main) notFound()
    const { data, total } = main
    const gas = gasolineYen(data.distance_km)
    const combos = [from.hub, ...from.altHubs].flatMap((f) =>
      [to.hub, ...to.altHubs]
        .filter((t) => t !== f)
        .map((t) => ({ f, t, r: totalOf(f, t) }))
        .filter((c) => c.r)
    )
    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebPage",
          name: `${from.name}から${to.name}の高速料金`,
          url: `${SITE_URL}/city/${slug}/`,
          inLanguage: "ja",
          ...(pairsFetchedAt ? { dateModified: pairsFetchedAt.slice(0, 10) } : {}),
        },
        {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "高速料金計算", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "都市別料金", item: `${SITE_URL}/city/` },
        { "@type": "ListItem", position: 3, name: `${from.name}〜${to.name}`, item: `${SITE_URL}/city/${slug}/` },
      ],
        },
      ],
    }
    return (
      <div className="min-h-svh bg-[#f7f8fa]">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <SiteHeader showAppBanner={false} />
        <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-12 pt-5">
          <div>
            <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
              <Link href="/" className="hover:text-primary hover:underline">高速料金計算</Link>
              <ChevronRight className="size-3.5" />
              <Link href="/city/" className="hover:text-primary hover:underline">都市別料金</Link>
              <ChevronRight className="size-3.5" />
              <span aria-current="page">{from.name}〜{to.name}</span>
            </nav>
            <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-[#0f2a52] sm:text-2xl">
              {from.name}から{to.name}まで車で行くといくら？
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
              {from.name}〜{to.name}を高速道路で走る場合、代表ICの
              <Link href={`/route/${pairSlug(from.hub, to.hub)}/`} className="font-bold text-primary hover:underline">
                {fromHub.name}IC→{toHub.name}IC
              </Link>
              で、普通車のETC料金は<strong className="text-slate-900">{yen(data.fares.etc)}</strong>、
              通常料金は<strong className="text-slate-900">{yen(data.fares.normal)}</strong>です。
              距離は{kmText(data.distance_km)}、所要時間は{timeText(data.distance_km)}が目安です。
            </p>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
              ガソリン代（燃費15km/L・170円/L、約{yen(gas)}）まで含めた片道合計は
              約<strong className="text-slate-900">{yen(total)}</strong>、
              往復では約<strong className="text-slate-900">{yen(total * 2)}</strong>になります。
              片道合計を割り勘すると、2人で1人約{yen(Math.round(total / 2))}、
              3人で1人約{yen(Math.round(total / 3))}、4人で1人約{yen(Math.round(total / 4))}です。
              {data.fares.midnight != null && <>深夜割引（0時〜4時）ならETC料金は{yen(data.fares.midnight)}</>}
              {data.fares.holiday != null && <>{data.fares.midnight != null ? "、" : ""}休日割引（土日祝、除外日を除く）なら{yen(data.fares.holiday)}まで下がります</>}
              {data.fares.midnight != null || data.fares.holiday != null ? "。" : ""}
            </p>
            <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-500">
              普通車／平日昼間／税込。{pairsFetchedDate && <>{pairsFetchedDate}時点の料金データ。</>}
              出典：各道路会社が公表する料金表をもとに算出（
              <Link href="/about/" className="font-bold text-primary hover:underline">算出方法</Link>
              ）。
            </p>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
              {from.note}
              {to.note}
              入口・出口のICが変わると料金も変わるため、下の表で代表IC以外の組み合わせも確認できます。
            </p>
          </div>

          <section aria-label="ICの組み合わせ別料金" className="flex flex-col gap-3">
            <SectionTitle>{from.name}〜{to.name}：ICの組み合わせ別料金（普通車）</SectionTitle>
            <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                    <th scope="col" className="px-4 py-2.5 font-bold">区間</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-bold">距離</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-bold">ETC料金</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-bold">合計（ガソリン込み）</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-bold">往復合計</th>
                  </tr>
                </thead>
                <tbody>
                  {combos.map(({ f, t, r }) => (
                    <tr key={`${f}-${t}`} className="border-b border-slate-100 last:border-b-0 hover:bg-blue-50/60">
                      <td className="px-4 py-2.5">
                        <Link href={`/route/${pairSlug(f, t)}/`} className="font-bold text-primary hover:underline">
                          {hubBySlug.get(f)?.name}IC → {hubBySlug.get(t)?.name}IC
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{kmText(r!.data.distance_km)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(r!.data.fares.etc)}</td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">{yen(r!.total)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(r!.total * 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <p className="text-sm text-slate-600">
            <Link href={`/city/${from.slug}/`} className="font-bold text-primary hover:underline">{from.name}発の料金一覧</Link>
            {" ／ "}
            <Link href={`/city/${to.slug}/`} className="font-bold text-primary hover:underline">{to.name}発の料金一覧</Link>
            {" ／ "}
            <Link href="/guide/holiday-discount-excluded-days/" className="font-bold text-primary hover:underline">休日割引が使えない日</Link>
          </p>
          <p className="text-xs leading-relaxed text-slate-500">
            ※料金は普通車の目安です。実際の料金は走行経路や割引の適用条件によって変わる場合があります。
            正確な情報は各道路事業者の公式サイトをご確認ください。
          </p>
        </main>
        <SiteFooter />
      </div>
    )
  }

  // 都市発一覧（層1）
  const hub = hubBySlug.get(city!.hub)!
  const rows = hubs
    .filter((h) => h.slug !== city!.hub)
    .map((h) => ({ hub: h, r: totalOf(city!.hub, h.slug) }))
    .filter((row) => row.r)
    .sort((a, b) => (a.r!.data.distance_km ?? 1e9) - (b.r!.data.distance_km ?? 1e9))
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "高速料金計算", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "都市別料金", item: `${SITE_URL}/city/` },
      { "@type": "ListItem", position: 3, name: `${city!.name}発`, item: `${SITE_URL}/city/${slug}/` },
    ],
  }
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader showAppBanner={false} />
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-12 pt-5">
        <div>
          <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
            <Link href="/" className="hover:text-primary hover:underline">高速料金計算</Link>
            <ChevronRight className="size-3.5" />
            <Link href="/city/" className="hover:text-primary hover:underline">都市別料金</Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">{city!.name}発</span>
          </nav>
          <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-bold leading-snug text-[#0f2a52] sm:text-2xl">
            {city!.name}発の高速料金一覧
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
            {city!.name}から車で高速道路を使う場合の、行き先別の料金一覧です。
            代表ICは
            <Link href={`/ic/${city!.hub}/`} className="font-bold text-primary hover:underline">{hub.name}IC</Link>
            （{hub.route_name}）で、普通車のETC料金にガソリン代（燃費15km/L・170円/L）を
            足した合計、往復合計、4人割り勘の目安を近い順に並べています。
          </p>
          <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-500">
            普通車／平日昼間／税込。{pairsFetchedDate && <>{pairsFetchedDate}時点の料金データ。</>}
            出典：各道路会社が公表する料金表をもとに算出（
            <Link href="/about/" className="font-bold text-primary hover:underline">算出方法</Link>
            ）。
          </p>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">{city!.note}</p>
        </div>

        <section aria-label="行き先別料金一覧" className="flex flex-col gap-3">
          <SectionTitle>{city!.name}（{hub.name}IC）から主要ICへ（普通車）</SectionTitle>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                  <th scope="col" className="px-4 py-2.5 font-bold">行き先</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">距離</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">ETC料金</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">合計（ガソリン込み）</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">往復合計</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">4人割り勘（1人）</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ hub: h, r }) => (
                  <tr key={h.slug} className="border-b border-slate-100 last:border-b-0 hover:bg-blue-50/60">
                    <td className="px-4 py-2.5">
                      <Link href={`/route/${pairSlug(city!.hub, h.slug)}/`} className="font-bold text-primary hover:underline">
                        {h.name}IC
                      </Link>
                      <span className="ml-2 text-xs text-slate-500">{h.area}・{h.route_name}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{kmText(r!.data.distance_km)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(r!.data.fares.etc)}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">{yen(r!.total)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(r!.total * 2)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{yen(Math.round(r!.total / 4))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <p className="text-sm text-slate-600">
          {cityPairs
            .filter((c) => c.from === city!.slug || c.to === city!.slug)
            .map((c, i) => (
              <span key={c.slug}>
                {i > 0 && " ／ "}
                <Link href={`/city/${c.slug}/`} className="font-bold text-primary hover:underline">
                  {cityBySlug.get(c.from)?.name}〜{cityBySlug.get(c.to)?.name}はいくら？
                </Link>
              </span>
            ))}
        </p>
        <p className="text-xs leading-relaxed text-slate-500">
          ※料金は普通車の目安です。実際の料金は走行経路や割引の適用条件によって変わる場合があります。
          正確な情報は各道路事業者の公式サイトをご確認ください。
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
