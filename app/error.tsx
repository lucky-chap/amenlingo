"use client"

import { useEffect } from "react"
import { report } from "@/lib/report"
import { Header, Notice } from "@/components/header"

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  useEffect(() => {
    const kind =
      error instanceof TypeError
        ? "TypeError"
        : error instanceof RangeError
          ? "RangeError"
          : "Error"
    report(kind)
  }, [error])

  return (
    <>
      <Header />
      <main className="room">
        <Notice>
          <h1>This screen couldn’t load</h1>
          <p>
            Check your connection and try again. The sample sermon is available
            from home.
          </p>
          <button className="primary" onClick={retry}>
            Try again
          </button>
        </Notice>
      </main>
    </>
  )
}
