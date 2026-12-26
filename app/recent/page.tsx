"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { Header } from "@/components/header"
import {
  historyKey,
  readHistory,
  recentKey,
  recentRooms,
  type Guide,
  type Recent,
} from "@/lib/companion"

export default function RecentPage() {
  const [now, setNow] = useState(0)
  const [rooms, setRooms] = useState<Recent[]>([])
  const [guides, setGuides] = useState<Guide[]>([])
  const [status, setStatus] = useState("Loading…")
  useEffect(() => {
    function refresh() {
      setNow(Date.now())
      try {
        setGuides(readHistory(localStorage.getItem(historyKey)))
        setRooms(recentRooms(sessionStorage.getItem(recentKey)))
        setStatus("")
      } catch {
        setStatus(
          "Could not open browser storage. You can still join with a room code."
        )
      }
    }
    refresh()
    window.addEventListener("focus", refresh)
    const timer = setInterval(refresh, 60000)
    return () => {
      window.removeEventListener("focus", refresh)
      clearInterval(timer)
    }
  }, [])
  function change(date: number, note?: string) {
    try {
      const old = readHistory(localStorage.getItem(historyKey))
      if (!old.some((g) => g.date === date)) throw Error()
      const next =
        note === undefined
          ? old.filter((g) => g.date !== date)
          : old.map((g) => (g.date === date ? { ...g, note } : g))
      localStorage.setItem(historyKey, JSON.stringify(next))
      setGuides(next)
      setStatus(
        note === undefined
          ? "Guide and notes removed."
          : "Notes saved on this browser."
      )
    } catch {
      setStatus(
        "Could not update the saved guide. Check browser storage and try again."
      )
    }
  }
  return (
    <>
      <Header />
      <main className="room library">
        <h1>Recent sermons &amp; notes</h1>
        <p>
          Finished guides opened in this tab appear here for up to six hours
          from the start of the service. Open a connected guide for earlier
          sermons and Ask AI.
        </p>
        <p role="status">{status}</p>
        <section className="study card">
          <h2>Recent services</h2>
          {!rooms.length && (
            <p>
              No recent guides in this tab.{" "}
              <Link className="text-link" href="/">
                Enter a service code
              </Link>{" "}
              to reopen an unexpired room.
            </p>
          )}
          {rooms.map((r) => (
            <Link
              className="library-row"
              key={r.code}
              href={"/listen/" + r.code}
            >
              <strong>{r.title}</strong>
              <span className="muted">
                {new Date(r.date).toLocaleString()} ·{" "}
                {r.connected ? "Connected guide · Supermemory" : "Study guide"}
              </span>
            </Link>
          ))}
        </section>
        <section className="study card">
          <h2>Saved guides</h2>
          <p>
            Choose <strong>Remember this guide</strong> after a service to keep
            excerpts and add notes here. Anyone using this browser profile can
            read them. AI answers are not saved automatically.
          </p>
          {guides.map((g) => (
            <details key={g.date} className="library-row">
              <summary>
                {g.title} · {new Date(g.date).toLocaleString()}
              </summary>
              {g.code && g.date + 21600000 > now && (
                <Link className="text-link" href={"/listen/" + g.code}>
                  Open connected guide
                </Link>
              )}
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  change(
                    g.date,
                    String(new FormData(event.currentTarget).get("note") ?? "")
                  )
                }}
              >
                <label>
                  My notes
                  <textarea
                    name="note"
                    rows={4}
                    maxLength={5000}
                    defaultValue={g.note}
                    placeholder="Write a reflection or paste an AI answer…"
                  />
                </label>
                <div className="actions">
                  <button className="primary">Save notes</button>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      if (confirm("Remove this saved guide and its notes?"))
                        change(g.date)
                    }}
                  >
                    Forget guide
                  </button>
                </div>
              </form>
              {g.lines.map((c) => (
                <p key={c.sequence}>
                  #{c.sequence} {c.en}
                </p>
              ))}
            </details>
          ))}
        </section>
      </main>
    </>
  )
}
