import Link from "next/link"
import { ChevronRight } from "lucide-react"

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 bg-white shadow-[0_1px_4px_rgba(15,42,82,0.12)]">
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
            <span className="block truncate text-lg font-extrabold leading-tight tracking-tight text-[#0f2a52]">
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
            className="rounded-md px-3 py-2 transition-colors hover:bg-slate-100 hover:text-primary"
          >
            料金検索
          </Link>
          <Link
            href="/ic/"
            className="rounded-md px-3 py-2 transition-colors hover:bg-slate-100 hover:text-primary"
          >
            IC一覧
          </Link>
        </nav>
      </div>
    </header>
  )
}

export function AppBanner() {
  return (
    <section aria-label="アプリの紹介" className="mt-10 overflow-hidden bg-[#eef3fa]">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 px-4 pt-10 sm:flex-row sm:items-end sm:gap-10">
        <div className="max-w-xl pb-0 text-center sm:pb-10 sm:text-left">
          <div className="flex items-center justify-center gap-3 sm:justify-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.png"
              alt="高速料金計算アプリのアイコン"
              width={56}
              height={56}
              className="size-14 rounded-xl shadow-sm"
            />
            <div className="text-left">
              <p className="text-xs font-bold text-primary">iPhoneアプリ</p>
              <p className="text-xl font-extrabold leading-tight text-[#0f2a52]">
                高速料金計算
              </p>
            </div>
          </div>
          <h2 className="mt-5 text-2xl font-extrabold leading-snug text-slate-900">
            高速料金、アプリでもっと
            <br className="hidden sm:block" />
            かんたんに。
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            出発地と目的地を選ぶだけ。ETC・通常料金、深夜・休日割引、ガソリン代と割り勘までまとめて分かります。
          </p>
          <a
            href="https://apps.apple.com/jp/app/id6458345949"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2.5 rounded-lg bg-black px-5 py-2.5 text-white transition-opacity hover:opacity-80"
          >
            <svg viewBox="0 0 384 512" className="h-7 w-auto fill-current" aria-hidden>
              <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
            </svg>
            <span className="text-left leading-tight">
              <span className="block text-[10px]">App Storeから</span>
              <span className="block text-base font-bold">ダウンロード</span>
            </span>
          </a>
          <p className="mt-2.5 text-[11px] text-slate-500">無料・iPhone対応</p>
        </div>
        <div className="w-44 shrink-0 self-end overflow-hidden sm:ml-auto sm:w-52">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/app-phone.jpg"
            alt="高速料金計算アプリの結果画面"
            width={560}
            height={1149}
            loading="lazy"
            className="block h-72 w-full object-cover object-top sm:h-80"
          />
        </div>
      </div>
    </section>
  )
}

export function SiteFooter() {
  return (
    <>
      <AppBanner />
      <footer className="bg-[#0f2a52] text-slate-300">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:grid-cols-[1fr_auto]">
        <div className="max-w-xl">
          <p className="text-base font-extrabold text-white">高速料金計算</p>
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
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-5xl px-4 py-3 text-[11px] text-slate-400">
          © 高速料金計算
        </p>
      </div>
      </footer>
    </>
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
      className={`border-l-4 border-primary pl-2.5 text-lg font-extrabold leading-snug text-[#0f2a52] ${className}`}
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
        <span className="block truncate text-[15px] font-medium text-slate-800">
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
