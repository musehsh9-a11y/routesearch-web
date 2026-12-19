import type { MetadataRoute } from "next"

import { SITE_URL } from "./layout"
import { hubs, pairSlug, pairs, pairsFetchedAt } from "@/lib/pairs"
import { guides } from "@/lib/guides"
import { cities, cityPairs } from "@/lib/cities"

export const dynamic = "force-static"

export default function sitemap(): MetadataRoute.Sitemap {
  const now = pairsFetchedAt ? new Date(pairsFetchedAt) : new Date()
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/ic/`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/city/`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    ...[...cities, ...cityPairs].map((c) => ({
      url: `${SITE_URL}/city/${c.slug}/`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${SITE_URL}/guide/`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/about/`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/privacy/`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    ...guides.map((g) => ({
      url: `${SITE_URL}/guide/${g.slug}/`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ]
  for (const h of hubs) {
    entries.push({
      url: `${SITE_URL}/ic/${h.slug}/`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    })
  }
  for (const [key, value] of Object.entries(pairs)) {
    if (!value) continue
    const [from, to] = key.split("__")
    entries.push({
      url: `${SITE_URL}/route/${pairSlug(from, to)}/`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    })
  }
  return entries
}
