import Script from "next/script"

// NEXT_PUBLIC_GA_ID（G-XXXXXXXXXX）をビルド時に渡したときだけタグを出す。
// 未設定なら何も出力しないので、測定IDが決まるまで本番に影響しない。
export function GoogleAnalytics() {
  const gaId = process.env.NEXT_PUBLIC_GA_ID
  if (!gaId) return null
  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`}
      </Script>
    </>
  )
}
