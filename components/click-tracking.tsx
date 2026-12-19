"use client"

import { useEffect } from "react"

import { track } from "@/lib/analytics"

// 外部リンクと区間/ICリンクのクリックをGA4へ送る。
export function ClickTracking() {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const a = (e.target as HTMLElement).closest?.("a")
      if (!a?.href) return
      const url = new URL(a.href, window.location.href)
      if (url.origin !== window.location.origin) {
        track("outbound_click", { destination: url.hostname })
      } else if (url.pathname.startsWith("/route/")) {
        track("route_link_click", { link_type: "route" })
      } else if (url.pathname.startsWith("/ic/")) {
        track("route_link_click", { link_type: "ic_hub" })
      } else if (url.pathname.startsWith("/guide/")) {
        track("route_link_click", { link_type: "guide" })
      }
    }
    function onToggle(e: Event) {
      const d = e.target as HTMLDetailsElement
      if (d.tagName === "DETAILS" && d.open) {
        track("faq_open", { question_id: d.querySelector("summary")?.textContent?.trim().slice(0, 50) ?? "" })
      }
    }
    document.addEventListener("click", onClick)
    document.addEventListener("toggle", onToggle, true)
    return () => {
      document.removeEventListener("click", onClick)
      document.removeEventListener("toggle", onToggle, true)
    }
  }, [])
  return null
}
