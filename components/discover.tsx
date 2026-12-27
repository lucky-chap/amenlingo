"use client"

import { sermonTitle } from "@/lib/sermon-titles"
import { StudyLoading } from "@/components/study-loading"
import Link from "next/link"
import { useEffect, useState } from "react"
import { usePaginatedQuery, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import type { Language } from "@/lib/service"
import { BookOpen, Search } from "lucide-react"

const labels = {
  en: [
    "Search all sermons",
    "Search by word or topic",
    "More passages",
    "No matching passages yet.",
    "Transcript",
    "Earlier",
    "Later",
    "Explore connections",
    "Search the transcript",
    "Finding passages…",
    "Original English",
  ],
  fr: [
    "Rechercher dans tous les messages",
    "Mot ou thème",
    "Plus de passages",
    "Aucun passage correspondant.",
    "Transcription",
    "Précédent",
    "Suivant",
    "Explorer les liens",
    "Rechercher dans la transcription",
    "Recherche en cours…",
    "Original anglais",
  ],
  es: [
    "Buscar en todos los sermones",
    "Palabra o tema",
    "Más pasajes",
    "Sin pasajes coincidentes.",
    "Transcripción",
    "Anterior",
    "Siguiente",
    "Explorar conexiones",
    "Buscar en la transcripción",
    "Buscando pasajes…",
    "Original en inglés",
  ],
}

export function passageUrl(id: string, lang: Language, sequence?: number) {
  return (
    "/recent/" +
    id +
    "?lang=" +
    lang +
    (sequence ? "&line=" + sequence + "#passage" : "")
  )
}

type GuideId = Id<"guides">
function Results({
  words,
  lang,
  guideId,
  collection,
  churchId,
}: {
  words: string
  lang: Language
  guideId?: GuideId
  churchId?: Id<"churches">
  collection?: "services" | "demo"
}) {
  const t = labels[lang]
  const { results, status, loadMore } = usePaginatedQuery(
    api.study.discover,
    { words, guideId, collection, churchId },
    { initialNumItems: 8 }
  )
  return (
    <div className="passage-results" aria-live="polite">
      {results.map((hit) => (
        <Link
          key={hit.guideId + ":" + hit.sequence}
          href={passageUrl(hit.guideId, lang, hit.sequence)}
        >
          <strong>{sermonTitle(hit, lang)} ↗</strong>
          <small>
            {hit.demo
              ? { en: "Demo", fr: "Démo", es: "Muestra" }[lang] +
                " · Obed · " +
                new Date(hit.date).toLocaleDateString(lang, { timeZone: "UTC" })
              : new Date(hit.date).toLocaleDateString(lang)}{" "}
            · #{hit.sequence}
            {!hit[lang] && " · " + t[10]}
          </small>
          <span lang={hit[lang] ? lang : "en"}>{hit[lang] || hit.en}</span>
        </Link>
      ))}
      {status === "CanLoadMore" ? (
        <button className="outline" onClick={() => loadMore(8)}>
          {t[2]}
        </button>
      ) : status === "Exhausted" ? (
        !results.length && <p>{t[3]}</p>
      ) : (
        <p className="connecting" role="status" lang={lang}>
          {t[9]}
        </p>
      )}
    </div>
  )
}
export function Discover({
  lang,
  guideId,
  collection,
  churchId,
}: {
  lang: Language
  guideId?: GuideId
  churchId?: Id<"churches">
  collection?: "services" | "demo"
}) {
  const [text, setText] = useState("")
  const [words, setWords] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setWords(text.trim()), 250)
    return () => clearTimeout(timer)
  }, [text])
  const t = labels[lang]
  return (
    <div className="discover">
      <label>
        <Search size={16} aria-hidden /> {guideId ? t[8] : t[0]}
        <input
          type="search"
          placeholder={t[1]}
          maxLength={120}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {text.trim() !== words
        ? text.trim() && (
            <p className="connecting" role="status" lang={lang}>
              {t[9]}
            </p>
          )
        : words && (
            <Results
              churchId={churchId}
              words={words}
              lang={lang}
              guideId={guideId}
              collection={collection}
            />
          )}
    </div>
  )
}

export function Transcript({
  id,
  lang,
  total,
  initial,
}: {
  id: GuideId
  lang: Language
  total: number
  initial?: number
}) {
  const [line, setLine] = useState(initial && initial <= total ? initial : 1)
  const rows = useQuery(api.study.passage, { guideId: id, sequence: line })
  const t = labels[lang]
  useEffect(() => {
    if (initial && rows?.length)
      document.getElementById("passage")?.scrollIntoView()
  }, [initial, rows?.length])
  return (
    <div className="transcript">
      <Discover guideId={id} lang={lang} />
      {rows === undefined && <StudyLoading lang={lang} view="passage" />}
      {rows?.map((row) => (
        <p
          key={row.sequence}
          className={row.sequence === line ? "focused" : ""}
        >
          <Link
            href={passageUrl(id, lang, row.sequence)}
            onClick={() => setLine(row.sequence)}
          >
            #{row.sequence}
          </Link>{" "}
          <span lang={row[lang] ? lang : "en"}>{row[lang] || row.en}</span>
          {!row[lang] && <small> · {t[10]}</small>}
        </p>
      ))}
      <div className="row">
        <button
          className="text-link"
          disabled={!rows || line <= 1}
          onClick={() => setLine(Math.max(1, line - 9))}
        >
          ← {t[5]}
        </button>
        <small>
          #{line} / {total}
        </small>
        <button
          className="text-link"
          disabled={!rows || line + 9 > total}
          onClick={() => setLine(line + 9)}
        >
          {t[6]} →
        </button>
      </div>
    </div>
  )
}

const names: Record<string, string[]> = {
  forgiveness: ["Forgiveness", "Pardon", "Perdón"],
  faith: ["Faith", "Foi", "Fe"],
  prayer: ["Prayer", "Prière", "Oración"],
  love: ["Love", "Amour", "Amor"],
  hope: ["Hope", "Espérance", "Esperanza"],
  peace: ["Peace", "Paix", "Paz"],
  generosity: ["Generosity", "Générosité", "Generosidad"],
  patience: ["Patience", "Patience", "Paciencia"],
  grace: ["Grace", "Grâce", "Gracia"],
  fear: ["Fear", "Peur", "Miedo"],
  gratitude: ["Gratitude", "Gratitude", "Gratitud"],
}
export function topicLabel(theme: string | undefined, lang: Language) {
  return theme
    ?.split(", ")
    .map((topic) =>
      Object.hasOwn(names, topic)
        ? names[topic][{ en: 0, fr: 1, es: 2 }[lang]]
        : topic
    )
    .join(", ")
}

export function ConceptMap({
  topics,
  demo,
  churchId,
  lang,
  title,
}: {
  demo?: string
  churchId?: Id<"churches">
  topics: string[]
  lang: Language
  title: string
}) {
  const [selected, select] = useState(topics[0])
  const active = selected || topics[0]
  const t = labels[lang]
  if (!topics.length || (!churchId && !demo)) return null
  return (
    <section className="concept-map">
      <h3>{t[7]}</h3>
      <div className="map-root">
        <BookOpen size={18} />
        {title}
      </div>
      <div className="map-branches">
        {topics.map((topic) => (
          <button
            key={topic}
            aria-pressed={active === topic}
            onClick={() => select(topic)}
          >
            {topicLabel(topic, lang)}
          </button>
        ))}
      </div>
      <Results
        churchId={churchId}
        key={active}
        collection={demo ? "demo" : "services"}
        words={active}
        lang={lang}
      />
    </section>
  )
}
