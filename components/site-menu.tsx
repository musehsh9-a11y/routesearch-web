"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Menu, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const LINKS = [
  { href: "/", label: "料金検索" },
  { href: "/traffic/", label: "交通情報マップ" },
  { href: "/sapa/", label: "SA・PA一覧" },
  { href: "/ic/", label: "IC一覧" },
  // ブログは別Worker配信のため通常のアンカーで遷移する
  { href: "/blog/", label: "ブログ", external: true },
] as const

export function SiteMenu() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", onKey)
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
  }, [open])

  const rowClass =
    "block px-5 py-3.5 text-base font-bold text-foreground transition-colors hover:bg-muted hover:text-primary"

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-10 shrink-0"
        aria-expanded={open}
        aria-controls="site-menu"
        aria-label={open ? "メニューを閉じる" : "メニューを開く"}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <X /> : <Menu />}
      </Button>

      <div
        className={cn(
          "fixed inset-0 z-[2000]",
          open ? "pointer-events-auto" : "pointer-events-none",
        )}
        aria-hidden={!open}
      >
        <div
          className={cn(
            "absolute inset-0 bg-black/50 transition-opacity duration-200",
            open ? "opacity-100" : "opacity-0",
          )}
          onClick={() => setOpen(false)}
        />
        <div
          id="site-menu"
          role="dialog"
          aria-modal="true"
          aria-label="メインメニュー"
          className={cn(
            "absolute inset-y-0 left-0 flex w-[72%] max-w-xs flex-col bg-white shadow-xl transition-transform duration-200",
            open ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <div className="flex items-center gap-2.5 border-b border-border px-5 py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.png"
              alt=""
              width={36}
              height={36}
              className="size-9 shrink-0 rounded-md"
            />
            <span className="text-base font-bold tracking-tight text-foreground">
              高速料金計算
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="ml-auto size-9 shrink-0"
              aria-label="メニューを閉じる"
              onClick={() => setOpen(false)}
            >
              <X />
            </Button>
          </div>
          <nav aria-label="メインメニュー" className="flex flex-col py-2">
            {LINKS.map((l) =>
              "external" in l && l.external ? (
                <a
                  key={l.href}
                  href={l.href}
                  className={rowClass}
                  tabIndex={open ? 0 : -1}
                  onClick={() => setOpen(false)}
                >
                  {l.label}
                </a>
              ) : (
                <Link
                  key={l.href}
                  href={l.href}
                  className={rowClass}
                  tabIndex={open ? 0 : -1}
                  onClick={() => setOpen(false)}
                >
                  {l.label}
                </Link>
              ),
            )}
          </nav>
          <div className="mt-auto border-t border-border px-5 py-4">
            <a
              href="https://apps.apple.com/jp/app/id6458345949"
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={open ? 0 : -1}
              className="flex h-11 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground transition-opacity hover:opacity-85"
            >
              アプリを使う
            </a>
          </div>
        </div>
      </div>
    </>
  )
}
