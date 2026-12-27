"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowRight,
  Hash,
  Languages,
  Radio,
  Headphones,
  MessagesSquare,
  ScanLine,
  BookMarked,
} from "lucide-react"
import { SermonPreview } from "@/components/sermon-preview"
import { Header } from "@/components/header"

export default function Page() {
  const router = useRouter()
  const [code, setCode] = useState("")
  const [error, setError] = useState(false)
  return (
    <div className="home">
      <Header hideLibrary />
      <main className="welcome">
        <div className="welcome-start">
          <div className="intro">
            <p className="eyebrow">
              <Languages size={16} /> English · Français · Español
            </p>
            <h1>
              Follow the sermon
              <br />
              in <em>your language.</em>
            </h1>
            <p>
              Your pastor speaks in English. Read live captions or listen on
              your phone in English, French or Spanish. No listener account
              needed.
            </p>
            <div className="hero-actions">
              <Link href="/host" className="text-link">
                <Radio size={19} /> Host
              </Link>
              <a href="#join" className="text-link">
                <Headphones size={19} /> Join
              </a>
            </div>
          </div>
          <SermonPreview />
        </div>
        <section className="walkthrough" aria-labelledby="walk-title">
          <h2 id="walk-title">
            From Sunday’s message to <em>midweek study.</em>
          </h2>
          <div>
            <article>
              <MessagesSquare />
              <h3>Listen in your language</h3>
              <p>
                Choose English, French or Spanish. Switch between audio and
                captions on your phone as the speaker teaches.
              </p>
            </article>
            <article>
              <ScanLine />
              <h3>Follow the Scripture</h3>
              <p>
                Open passages as they’re mentioned and pick a Bible edition.
                Chapter references start with a short preview.
              </p>
            </article>
            <article>
              <BookMarked />
              <h3>Return to the teaching</h3>
              <p>
                Explore the main ideas, compare related sermons and choose one
                practical step. Keep personal notes in your browser.
              </p>
            </article>
          </div>
        </section>
        <div className="entry-grid" id="join">
          <form
            className="entry"
            onSubmit={(event) => {
              event.preventDefault()
              if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return setError(true)
              router.push("/listen/" + code)
            }}
          >
            <h2>
              <Headphones /> Join a service
            </h2>
            <p>
              Enter the six-character code from your host, then choose how to
              follow along.
            </p>
            <div className="join">
              <Hash aria-hidden="true" size={22} />
              <input
                value={code}
                onChange={(e) => {
                  setError(false)
                  setCode(e.target.value.toUpperCase().replace(/[\s-]/g, ""))
                }}
                aria-label="Service code"
                placeholder="Enter service code"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck="false"
                aria-invalid={error}
                aria-describedby={error ? "code-error" : undefined}
              />
              <button className="primary">
                Join <ArrowRight size={19} />
              </button>
            </div>
            {error && (
              <p id="code-error" role="alert">
                Enter the six letters and numbers shared by your host.
              </p>
            )}
          </form>

          <section className="entry">
            <h2>
              <Radio /> Host a service
            </h2>
            <p>
              Start a room, share its code or QR link, then speak into your
              microphone or type.
            </p>
            <Link href="/host" className="button primary">
              Host a service <ArrowRight size={19} />
            </Link>
          </section>
        </div>
      </main>
    </div>
  )
}
