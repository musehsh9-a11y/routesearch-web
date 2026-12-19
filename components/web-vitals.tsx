"use client"

import { useReportWebVitals } from "next/web-vitals"

import { track } from "@/lib/analytics"

// Core Web Vitals（LCP/CLS/INP等）をGA4へ送る。
export function WebVitals() {
  useReportWebVitals((metric) => {
    track("web_vitals", {
      metric_name: metric.name,
      metric_value: Math.round(metric.name === "CLS" ? metric.value * 1000 : metric.value),
      metric_rating: metric.rating ?? "",
    })
  })
  return null
}
