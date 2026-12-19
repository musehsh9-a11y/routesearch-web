import type { MetadataRoute } from "next"

import { SITE_URL } from "./layout"
import { hubs, pairSlug, pairs } from "@/lib/pairs"

export const dynamic = "force-static"

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/ic/`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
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
