"use client"

import Link from "next/link"
import {
  AudioLines,
  Moon,
  Sun,
  CirclePlay,
  Radio,
  Headphones,
} from "lucide-react"
import { useTheme } from "next-themes"

function AudioLogo() {
  return (
    <span className="keycap" aria-hidden="true">
      <AudioLines />
    </span>
  )
}

export function Header() {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <div className="mast-space">
      <header className="mast">
        <div className="mast-inner">
          <Link href="/" className="wordmark">
            <AudioLogo />
            AmenLingo
          </Link>
          <nav aria-label="Main navigation">
            <Link href="/#join">
              <Headphones />
              Join
            </Link>
            <Link href="/host">
              <Radio />
              Host
            </Link>
            <a
              href="https://youtu.be/bBvg5xV-dH4"
              target="_blank"
              rel="noreferrer"
            >
              <CirclePlay />
              Demo
            </a>
          </nav>
          <button
            className="theme"
            aria-label="Switch light or dark theme"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
          >
            <Moon className="moon" size={20} />
            <Sun className="sun" size={20} />
          </button>
        </div>
      </header>
    </div>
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
