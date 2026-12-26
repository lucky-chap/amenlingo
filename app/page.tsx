"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowRight, CirclePlay, Hash } from "lucide-react"
import { Header } from "@/components/header"

export default function Page() {
  const router = useRouter()
  const [code, setCode] = useState("")
  const [error, setError] = useState(false)
  return (
    <div className="home">
      <svg
        className="waves"
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
      >
        {Array.from({ length: 28 }, (_, i) => (
          <path
            key={i}
            vectorEffect="non-scaling-stroke"
            strokeWidth="0.8"
            d={`M0 ${30 + i * 7} C380 ${20 + i * 12} 450 ${350 - i * 8} 850 ${170 + i * 3} S1240 ${-35 + i * 11} 1440 ${80 + i * 5}`}
          />
        ))}
      </svg>
      <Header home />
      <main className="welcome">
        <h1>
          Follow the sermon
          <br />
          <em>in your language.</em>
        </h1>
        <p>
          Read live captions or listen along in English, French, or Spanish.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return setError(true)
            router.push("/listen/" + code)
          }}
        >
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
        <div>
          <Link href="/recent" className="text-link">
            Recent sermons &amp; notes
          </Link>
        </div>
        <Link href="/demo" className="sample">
          <CirclePlay size={18} />
          Try a sample sermon
        </Link>
      </main>
    </div>
  )
}
