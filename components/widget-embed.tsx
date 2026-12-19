"use client"

import Script from "next/script"
import { useState } from "react"

export const WIDGET_SNIPPET = `<div data-kosoku-ryokin-widget></div>
<script src="https://kosoku-ryokin.com/widget.js" async></script>`

export function WidgetSnippet() {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <pre className="overflow-x-auto rounded-lg bg-[#0f2a52] p-4 text-xs leading-relaxed text-white">
        {WIDGET_SNIPPET}
      </pre>
      <button
        type="button"
        className="self-start rounded-md bg-primary px-4 py-2 text-sm font-bold text-white hover:opacity-90"
        onClick={async () => {
          await navigator.clipboard.writeText(WIDGET_SNIPPET)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        }}
      >
        {copied ? "コピーしました" : "設置コードをコピー"}
      </button>
    </div>
  )
}

export function WidgetPreview() {
  return (
    <div>
      <div data-kosoku-ryokin-widget data-from="東京駅" data-to="大阪駅" />
      <Script src="/widget.js" strategy="afterInteractive" />
    </div>
  )
}
