import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight } from "lucide-react"

import { SITE_URL } from "@/app/layout"
import { Button } from "@/components/ui/button"
import { SectionTitle, SiteFooter, SiteHeader } from "@/components/site-shell"
import { guideBySlug, guides } from "@/lib/guides"

export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const guide = guideBySlug.get(slug)
  if (!guide) return {}
  return {
    title: guide.title,
    description: guide.description,
    alternates: { canonical: `/guide/${slug}/` },
    openGraph: { title: guide.title, description: guide.description, url: `/guide/${slug}/`, type: "article" },
    twitter: { card: "summary_large_image", title: guide.title, description: guide.description },
  }
}

export default async function GuidePage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const guide = guideBySlug.get(slug)
  if (!guide) notFound()
  const others = guides.filter((g) => g.slug !== slug)
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: guide.title,
        description: guide.description,
        inLanguage: "ja",
        mainEntityOfPage: `${SITE_URL}/guide/${slug}/`,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "高速料金計算", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "解説記事", item: `${SITE_URL}/guide/` },
          { "@type": "ListItem", position: 3, name: guide.title, item: `${SITE_URL}/guide/${slug}/` },
        ],
      },
    ],
  }
  return (
    <div className="min-h-svh bg-[#f7f8fa]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader />
      <main className="mx-auto flex max-w-3xl flex-col gap-8 px-4 pb-12 pt-5">
        <div>
          <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
            <Link href="/" className="hover:text-primary hover:underline">高速料金計算</Link>
            <ChevronRight className="size-3.5" />
            <Link href="/guide/" className="hover:text-primary hover:underline">解説記事</Link>
            <ChevronRight className="size-3.5" />
            <span aria-current="page">{guide.title}</span>
          </nav>
          <h1 className="mt-3 border-l-4 border-primary pl-2.5 text-xl font-extrabold leading-snug text-[#0f2a52] sm:text-2xl">
            {guide.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{guide.description}</p>
        </div>
        {guide.sections.map((s) => (
          <section key={s.heading} className="flex flex-col gap-3">
            <SectionTitle>{s.heading}</SectionTitle>
            <div className="rounded-md border border-slate-200 bg-white px-4 py-4">
              {s.body.map((p, i) => (
                <p key={i} className="text-sm leading-relaxed text-slate-700 [&+&]:mt-3">{p}</p>
              ))}
            </div>
          </section>
        ))}
        <div>
          <Button render={<Link href="/" />} className="h-11 w-full rounded-md font-bold sm:w-auto sm:px-8">
            高速料金を計算する
          </Button>
        </div>
        <section aria-label="他の解説記事" className="flex flex-col gap-3">
          <SectionTitle>他の解説記事</SectionTitle>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-md border border-slate-200 bg-white">
            {others.map((g) => (
              <li key={g.slug}>
                <Link href={`/guide/${g.slug}/`} className="block px-4 py-3 text-sm font-bold text-primary hover:bg-blue-50/60 hover:underline">
                  {g.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
