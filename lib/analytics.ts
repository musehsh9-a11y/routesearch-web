// GA4カスタムイベント送信。gtag未読み込み（測定ID未設定・広告ブロック等）なら何もしない。
declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void
  }
}

export function track(event: string, params?: Record<string, string | number>) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return
  window.gtag("event", event, params ?? {})
}
