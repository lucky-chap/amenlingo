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
      <div className="landscape" aria-hidden="true" />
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
        <Link href="/demo" className="sample">
          <CirclePlay size={23} />
          Try a sample sermon
        </Link>
      </main>
    </div>
  )
}
