"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { usePaginatedQuery } from "convex/react"
import { ArrowUpRight, BookOpen } from "lucide-react"
import { api } from "@/convex/_generated/api"
import { historyKey, readHistory, type Guide } from "@/lib/companion"

export default function Library() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.study.library,
    {},
    { initialNumItems: 12 }
  )
  const [legacy, setLegacy] = useState<Guide[]>([])
  useEffect(() => {
    function refresh() {
      try {
        setLegacy(readHistory(localStorage.getItem(historyKey)))
      } catch {
        /* Private browser storage is optional. */
      }
    }
    refresh()
    window.addEventListener("storage", refresh)
    return () => window.removeEventListener("storage", refresh)
  }, [])
  return (
    <section className="library">
      <p className="eyebrow">
        <BookOpen size={16} /> Public library
      </p>
      <h1>
        Study the <em>sermons.</em>
      </h1>
      <p>
        Revisit a teaching, read the passages and follow its connections to
        earlier services.
      </p>
      {status === "LoadingFirstPage" ? (
        <p role="status">Opening the library…</p>
      ) : results.length === 0 ? (
        <div className="publication">
          The first guide will appear when a service ends.
        </div>
      ) : null}
      <div className="guide-grid">
        {results.map((g) => (
          <Link key={g.id} href={"/recent/" + g.id}>
            <div className="cover">
              <BookOpen size={30} />
              <span>{g.reference}</span>
            </div>
            <small>
              {new Date(g.date).toLocaleDateString("en", { dateStyle: "long" })}
            </small>
            <h2>
              {g.title}
              <ArrowUpRight size={20} />
            </h2>
          </Link>
        ))}
      </div>
      {status === "CanLoadMore" && (
        <button className="outline" onClick={() => loadMore(12)}>
          More sermons
        </button>
      )}
      {status === "LoadingMore" && <p role="status">Loading…</p>}
      {legacy.length > 0 && (
        <details>
          <summary>Older private saves on this browser</summary>
          {legacy.map((g) => (
            <details key={g.date}>
              <summary>{g.title}</summary>
              <p>{g.note}</p>
              {g.lines.map((c) => (
                <p key={c.sequence}>{c.en}</p>
              ))}
            </details>
          ))}
        </details>
      )}
    </section>
  )
}
