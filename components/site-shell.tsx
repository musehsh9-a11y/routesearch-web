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

export function SiteFooter() {
  return (
    <footer className="mt-4 bg-[#0f2a52] text-slate-300">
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
