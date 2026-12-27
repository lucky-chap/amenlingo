"use client"

import { SermonActions } from "./sermon-actions"
import type { Id } from "@/convex/_generated/dataModel"
import { sermonTitle } from "@/lib/sermon-titles"
import { StudyLoading } from "@/components/study-loading"
import { Discover } from "@/components/discover"
import { languages, type Language } from "@/lib/service"
import Link from "next/link"
import { useEffect, useState } from "react"
import { usePaginatedQuery } from "convex/react"
import { ArrowUpRight, BookOpen, Church } from "lucide-react"
import { api } from "@/convex/_generated/api"
import { historyKey, readHistory, type Guide } from "@/lib/companion"

const libraryCopy = {
  en: {
    label: "Public library",
    managed: "My library",
    heading: (
      <>
        Recent <em>sermons.</em>
      </>
    ),
    description:
      "Revisit a teaching, read the passages and follow its connections to other services.",
    language: "Library language",
    empty: "Recorded services will appear here when they end.",
    more: "More sermons",
    saves: "Older private saves on this browser",
    demo: "Demo",
  },
  fr: {
    label: "Bibliothèque publique",
    managed: "Ma bibliothèque",
    heading: (
      <>
        Prédications <em>récentes.</em>
      </>
    ),
    description:
      "Retrouvez une prédication, lisez les passages bibliques et découvrez les liens avec d’autres cultes.",
    language: "Langue de la bibliothèque",
    empty: "Les cultes enregistrés apparaîtront ici une fois terminés.",
    more: "Plus de prédications",
    saves: "Anciens enregistrements privés dans ce navigateur",
    demo: "Démo",
  },
  es: {
    label: "Biblioteca pública",
    managed: "Mi biblioteca",
    heading: (
      <>
        Sermones <em>recientes.</em>
      </>
    ),
    description:
      "Vuelve a un sermón, lee los pasajes bíblicos y descubre cómo se relaciona con otros cultos.",
    language: "Idioma de la biblioteca",
    empty: "Los cultos grabados aparecerán aquí cuando terminen.",
    more: "Más sermones",
    saves: "Archivos privados guardados anteriormente en este navegador",
    demo: "Muestra",
  },
}

export default function Library({
  churchId,
  name,
}: {
  churchId?: Id<"churches">
  name: string
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.study.library,
    { churchId },
    { initialNumItems: 12 }
  )
  const samples = usePaginatedQuery(
    api.study.library,
    { churchId, demo: true },
    { initialNumItems: 5 }
  )
  const sermons = [...results, ...samples.results].sort(
    (a, b) => b.date - a.date
  )
  const [lang, setLang] = useState<Language>("en")
  const copy = libraryCopy[lang]
  const [legacy, setLegacy] = useState<Guide[]>([])
  useEffect(() => {
    if (churchId) return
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
  }, [churchId])
  return (
    <section className="library" lang={lang}>
      {churchId && (
        <div className="languages" role="group" aria-label={copy.language}>
          {(Object.keys(languages) as Language[]).map((key) => (
            <button
              key={key}
              lang={key}
              aria-pressed={lang === key}
              onClick={() => setLang(key)}
            >
              {languages[key]}
            </button>
          ))}
        </div>
      )}
      <p className="eyebrow">
        {churchId ? (
          <Church
            size={18}
            aria-hidden
            color="var(--accent)"
            style={{ flexShrink: 0 }}
          />
        ) : (
          <BookOpen size={16} />
        )}{" "}
        <span>
          {churchId ? copy.label : copy.managed} · <bdi>{name}</bdi>
        </span>
      </p>
      <h1>{copy.heading}</h1>
      <p>
        {churchId
          ? copy.description
          : "Manage the sermons people can find on your church page."}
      </p>
      <Discover lang={lang} churchId={churchId} />
      {status === "LoadingFirstPage" ||
      samples.status === "LoadingFirstPage" ? (
        <StudyLoading lang={lang} view="library" />
      ) : sermons.length === 0 ? (
        <div className="publication">{copy.empty}</div>
      ) : null}
      {sermons.length > 0 && (
        <div className="guide-grid">
          {sermons.map((g) => (
            <div className="library-entry" key={g.id}>
              <Link href={"/recent/" + g.id + "?lang=" + lang}>
                <div className="cover">
                  <BookOpen size={30} />
                  <span>{g.reference}</span>
                </div>
                {g.churchName && (
                  <p className="church-name">
                    <bdi>{g.churchName}</bdi>
                  </p>
                )}
                <small>
                  {g.demo
                    ? copy.demo +
                      " · Obed · " +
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
              {!churchId && !g.demo && (
                <SermonActions
                  lang={lang}
                  guideId={g.id}
                  title={g.title}
                  writing={g.writing}
                />
              )}
            </div>
          ))}
        </div>
      )}
      {status === "CanLoadMore" && (
        <button className="outline" onClick={() => loadMore(12)}>
          {copy.more}
        </button>
      )}
      {status === "LoadingMore" && <StudyLoading lang={lang} view="more" />}
      {!churchId && legacy.length > 0 && (
        <details>
          <summary>{copy.saves}</summary>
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
