"use client"

import { sermonTitle } from "@/lib/sermon-titles"
import { StudyLoading } from "@/components/study-loading"
import { useDemoVisibility } from "@/hooks/use-demo-visibility"
import { Discover } from "@/components/discover"
import { languages, type Language } from "@/lib/service"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useMutation, usePaginatedQuery } from "convex/react"
import { ArrowUpRight, BookOpen } from "lucide-react"
import { api } from "@/convex/_generated/api"
import { historyKey, readHistory, type Guide } from "@/lib/companion"

export default function Library() {
  const { hidden, toggleDemos } = useDemoVisibility()
  const { results, status, loadMore } = usePaginatedQuery(
    api.study.library,
    { demo: hidden ? false : "all" },
    { initialNumItems: 12 }
  )
  const seed = useMutation(api.study.seedFaith)
  const [seedStatus, setSeedStatus] = useState<"pending" | "ready" | "failed">(
    "pending"
  )
  useEffect(() => {
    void seed().then(
      () => setSeedStatus("ready"),
      () => setSeedStatus("failed")
    )
  }, [seed])
  const [lang, setLang] = useState<Language>("fr")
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
        Recent <em>sermons.</em>
      </h1>
      <p>
        Revisit a teaching, read the passages and follow its connections to
        other services.
      </p>
      <div className="languages">
        {(Object.keys(languages) as Language[]).map((key) => (
          <button
            key={key}
            aria-pressed={lang === key}
            onClick={() => setLang(key)}
          >
            {languages[key]}
          </button>
        ))}
      </div>
      <Discover lang={lang} collection={hidden ? "services" : undefined} />
      <button className="text-link" lang={lang} onClick={toggleDemos}>
        {
          {
            en: hidden ? "Reveal demo" : "Hide demo",
            fr: hidden ? "Afficher la démo" : "Masquer la démo",
            es: hidden ? "Mostrar la demo" : "Ocultar la demo",
          }[lang]
        }
      </button>
      {seedStatus === "failed" && !hidden && !results.some((g) => g.demo) && (
        <p role="status">Sample sermons are unavailable.</p>
      )}
      {status === "LoadingFirstPage" ||
      (!hidden && seedStatus === "pending" && !results.length) ? (
        <StudyLoading lang={lang} view="library" />
      ) : results.length === 0 ? (
        <div className="publication">
          Recorded services will appear here when they end.
        </div>
      ) : null}
      {results.length > 0 && (
        <div className="guide-grid">
          {results.map((g) => (
            <Link key={g.id} href={"/recent/" + g.id + "?lang=" + lang}>
              <div className="cover">
                <BookOpen size={30} />
                <span>{g.reference}</span>
              </div>
              <small>
                {g.demo
                  ? "Demo · Obed · " +
                    new Date(g.date).toLocaleDateString(lang, {
                      dateStyle: "medium",
                      timeZone: "UTC",
                    })
                  : new Date(g.date).toLocaleDateString(lang, {
                      dateStyle: "medium",
                    })}
              </small>
              <h2>
                {sermonTitle(g, lang)}
                <ArrowUpRight size={20} />
              </h2>
            </Link>
          ))}
        </div>
      )}
      {status === "CanLoadMore" && (
        <button className="outline" onClick={() => loadMore(12)}>
          {
            { en: "More sermons", fr: "Plus de messages", es: "Más sermones" }[
              lang
            ]
          }
        </button>
      )}
      {status === "LoadingMore" && <StudyLoading lang={lang} view="more" />}
      {legacy.length > 0 && (
        <details>
          <summary>Older private saves on this browser</summary>
          {legacy.map((g) => (
            <details key={g.date}>
              <summary>{sermonTitle(g, lang)}</summary>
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
