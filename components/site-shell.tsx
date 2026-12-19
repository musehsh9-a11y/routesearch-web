import Link from "next/link"
import { ChevronRight } from "lucide-react"

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-[#f2f2f7]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[680px] items-center gap-2.5 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon.png"
            alt="高速料金計算のアプリアイコン"
            width={36}
            height={36}
            className="size-9 shrink-0 rounded-[10px]"
          />
          <span className="truncate text-[17px] font-extrabold tracking-tight text-slate-800">
            高速料金計算
          </span>
        </Link>
        <nav className="ml-auto flex shrink-0 items-center gap-4 text-sm font-medium text-primary">
          <Link href="/" className="hover:opacity-70">
            計算
          </Link>
          <Link href="/ic/" className="hover:opacity-70">
            IC一覧
          </Link>
        </nav>
      </div>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="mx-auto max-w-[680px] px-4 pb-10 pt-2">
      <div className="rounded-[20px] bg-white px-5 py-4 text-xs leading-relaxed text-slate-500">
        <p className="text-sm font-bold text-slate-800">高速料金計算</p>
        <p className="mt-1">
          表示される料金・距離・所要時間は目安です。実際の料金は走行経路や割引の適用条件によって
          変わる場合があります。正確な情報は各道路事業者の公式サイトをご確認ください。
          地名検索にはOpenStreetMap（Nominatim）を利用しています。© OpenStreetMap contributors
        </p>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-medium text-primary">
          <Link href="/" className="hover:opacity-70">
            高速料金を計算する
          </Link>
          <Link href="/ic/" className="hover:opacity-70">
            主要ICの料金一覧
          </Link>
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
      className={`px-1 text-[13px] font-bold uppercase tracking-wider text-slate-500 ${className}`}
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
      className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50 active:bg-slate-100"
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
