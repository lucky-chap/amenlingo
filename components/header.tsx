"use client"

import Link from "next/link"
import { AudioLines, Moon, Radio, Sun } from "lucide-react"
import { useTheme } from "next-themes"

export function Header({ home = false }: { home?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <header className="header">
      <Link href="/" className="brand">
        <AudioLines className="mark" aria-hidden />
        SermonBridge
      </Link>
      <nav>
        {home ? (
          <Link className="button outline" href="/host">
            <Radio size={19} />
            Host a service
          </Link>
        ) : (
          <Link className="back" href="/">
            Home
          </Link>
        )}
        <button
          className="theme"
          aria-label="Switch light or dark theme"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <Moon className="moon" size={20} />
          <Sun className="sun" size={20} />
        </button>
      </nav>
    </header>
  )
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <section className="notice card" role="status">
      {children}
      <Link href="/" className="button outline">
        Back home
      </Link>
    </section>
  )
}
