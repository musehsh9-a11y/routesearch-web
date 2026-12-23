import Link from "next/link"
import { ChevronRight } from "lucide-react"

export function SiteHeader({
  showAppBanner = true,
  appStrip = true,
}: {
  showAppBanner?: boolean
  /** 大きいアプリカードが無いページ用の最上部帯バナー */
  appStrip?: boolean
}) {
  return (
    <>
    <header className="contents">
      {!showAppBanner && appStrip && <AppStrip />}
      <div className="bg-white shadow-[0_1px_4px_rgba(15,42,82,0.12)]">
      <div className="h-1 bg-[#0f2a52]" aria-hidden />
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon.png"
            alt="高速料金計算のアイコン"
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-md"
          />
          <span className="min-w-0">
            <span className="block truncate text-lg font-bold leading-tight tracking-tight text-[#0f2a52]">
              高速料金計算
            </span>
            <span className="hidden truncate text-[11px] leading-tight text-slate-500 sm:block">
              ETC・通常料金とガソリン代をまとめて計算
            </span>
          </span>
        </Link>
        <nav
          aria-label="メインメニュー"
          className="ml-auto flex shrink-0 items-center text-sm font-bold text-slate-700"
        >
          <Link
            href="/"
            className="rounded-md px-2 py-2 transition-colors hover:bg-slate-100 hover:text-primary sm:px-3"
          >
            料金検索
          </Link>
          <Link
            href="/ic/"
            className="rounded-md px-2 py-2 transition-colors hover:bg-slate-100 hover:text-primary sm:px-3"
          >
            IC一覧
          </Link>
          <Link
            href="/guide/"
            className="hidden rounded-md px-3 py-2 transition-colors hover:bg-slate-100 hover:text-primary sm:block"
          >
            解説記事
          </Link>
          {/* ブログは別Worker配信のため通常のアンカーで遷移する */}
          <a
            href="/blog/"
            className="rounded-md px-2 py-2 transition-colors hover:bg-slate-100 hover:text-primary sm:px-3"
          >
            ブログ
          </a>
        </nav>
      </div>
      </div>
    </header>
    {showAppBanner && <AppBanner />}
    </>
  )
}

export function AppStrip() {
  return (
    <section aria-label="アプリの紹介" className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.png" alt="" width={36} height={36} className="size-9 shrink-0 rounded" />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-bold text-slate-900">高速料金計算アプリ</span>
          <span className="block truncate text-[11px] text-slate-500">ETC・通常・ガソリン代・割り勘をまとめて計算</span>
        </span>
        <a
          href="https://apps.apple.com/jp/app/id6458345949"
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-sm bg-[#0f2a52] px-3.5 py-2 text-sm font-bold text-white transition-opacity hover:opacity-85"
        >
          アプリを使う ›
        </a>
      </div>
    </section>
  )
}

export function AppBanner() {
  return (
    <section aria-label="アプリの紹介" className="border-b border-slate-200 bg-white text-[#0f2a52]">
      <div className="mx-auto flex max-w-5xl items-end gap-5 px-4 pt-6 sm:gap-10">
        <div className="w-[32%] max-w-40 shrink-0 overflow-hidden rounded-t-[1.4rem] ring-1 ring-slate-200 sm:max-w-48">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/app-phone.jpg"
            alt="高速料金計算アプリの結果画面"
            width={560}
            height={1149}
            className="block h-52 w-full object-cover object-top sm:h-72"
          />
        </div>
        <div className="min-w-0 flex-1 self-center pb-6">
          <h2 className="text-[clamp(1rem,5.4vw,1.375rem)] font-bold leading-snug tracking-tight sm:text-3xl">
            高速料金、
            <br />
            アプリでかんたんに。
          </h2>
          <p className="mt-2 text-sm text-slate-600">ETC・通常・ガソリン代・割り勘</p>
          <a
            href="https://apps.apple.com/jp/app/id6458345949"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="App Storeで高速料金計算をダウンロード"
            className="mt-4 inline-flex items-center gap-2.5 rounded-lg bg-black px-4 py-2 text-white transition-opacity hover:opacity-85 sm:mt-6 sm:px-5 sm:py-2.5"
          >
            <svg viewBox="0 0 384 512" className="h-6 w-auto fill-current sm:h-7" aria-hidden>
              <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
            </svg>
            <span className="text-left leading-tight">
              <span className="block text-[9px] sm:text-[10px]">Download on the</span>
              <span className="block text-base font-bold sm:text-lg">App Store</span>
            </span>
          </a>
        </div>
      </div>
    </section>
  )
}

export function SiteFooter() {
  return (
    <footer className="bg-[#0f2a52] text-slate-300">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:grid-cols-[1fr_auto]">
        <div className="max-w-xl">
          <p className="text-base font-bold text-white">高速料金計算</p>
          <p className="mt-2 text-xs leading-relaxed">
            表示される料金・距離・所要時間は目安です。実際の料金は走行経路や割引の適用条件によって
            変わる場合があります。正確な情報は各道路事業者の公式サイトをご確認ください。
            地名検索にはOpenStreetMap（Nominatim）を利用しています。© OpenStreetMap contributors
          </p>
        </div>
        <nav aria-label="フッターメニュー" className="text-sm">
          <p className="font-bold text-white">メニュー</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            <li>
              <Link href="/" className="hover:text-white hover:underline">
                高速料金を計算する
              </Link>
            </li>
            <li>
              <Link href="/ic/" className="hover:text-white hover:underline">
                主要ICの料金一覧
              </Link>
            </li>
            <li>
              <Link href="/city/" className="hover:text-white hover:underline">
                都市別の高速料金
              </Link>
            </li>
            <li>
              <Link href="/guide/" className="hover:text-white hover:underline">
                ETC割引・高速料金の解説記事
              </Link>
            </li>
            <li>
              {/* ブログは別Worker配信のため通常のアンカーで遷移する */}
              <a href="/blog/" className="hover:text-white hover:underline">
                車旅・無料キャンプ場ブログ
              </a>
            </li>
            <li>
              <Link href="/widget/" className="hover:text-white hover:underline">
                料金計算ウィジェット（無料埋め込み）
              </Link>
            </li>
            <li>
              <Link href="/about/" className="hover:text-white hover:underline">
                運営者情報・出典・免責事項
              </Link>
            </li>
            <li>
              <Link href="/privacy/" className="hover:text-white hover:underline">
                プライバシーポリシー
              </Link>
            </li>
            <li>
              <Link href="/legal/terms/" className="hover:text-white hover:underline">
                高速料金API 利用規約
              </Link>
            </li>
            <li>
              <Link href="/legal/tokushoho/" className="hover:text-white hover:underline">
                特定商取引法に基づく表記
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-5xl px-4 py-3 text-[11px] text-slate-400">
          © 高速料金計算
        </p>
      </div>
    </footer>
  )
}

export function SectionTitle({
  children,
  className = "",
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <h2
      className={`border-l-4 border-primary pl-2.5 text-lg font-bold leading-snug text-[#0f2a52] ${className}`}
    >
      {children}
    </h2>
  )
}

export function ListRow({
  href,
  title,
  sub,
  value,
}: {
  href: string
  title: string
  sub?: string
  value?: string
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-blue-50/60"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-normal text-slate-800">
          {title}
        </span>
        {sub && (
          <span className="block truncate text-xs text-slate-500">{sub}</span>
        )}
      </span>
      {value && (
        <span className="shrink-0 text-[15px] font-bold tabular-nums text-slate-800">
          {value}
        </span>
      )}
      <ChevronRight className="size-4 shrink-0 text-slate-300" />
    </Link>
  )
}
