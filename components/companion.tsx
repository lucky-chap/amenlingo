import { sermonTitle } from "@/lib/sermon-titles"
import { passageUrl } from "./discover"
import { useAction } from "convex/react"
import { api } from "@/convex/_generated/api"
import Link from "next/link"
import { ArrowUp } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { studyThemes } from "@/lib/companion"
import type { Language, Room } from "@/lib/service"

type Earlier = NonNullable<Room["partner"]>["related"][number]
export function ArchiveExcerpt({
  item,
  lang,
}: {
  item: Earlier
  lang: Language
}) {
  return (
    <details className="comparison">
      <summary>
        {sermonTitle(item, lang)}
        <small>
          {
            {
              en: "Archived excerpt",
              fr: "Extrait archivé",
              es: "Fragmento archivado",
            }[lang]
          }
        </small>
      </summary>
      <blockquote lang="en">{item.text}</blockquote>
    </details>
  )
}

export function Companion({
  room,
  lang,
  tab,
  links,
  demo,
}: {
  demo?: string
  room: Room
  lang: Language
  tab: number
  links?: { id: string; date: number; title: string }[]
}) {
  if (!room.partner) return null
  const lines = [...(room.teachings ?? []), ...(room.guide ?? [])]
  return (
    <Partner
      key={room.partner.code}
      partner={room.partner}
      demo={demo}
      roomLinks={links}
      lang={lang}
      tab={tab}
      title={sermonTitle(room, lang)}
      topic={studyThemes(lines, lang)[0]}
    />
  )
}

function Partner({
  demo,
  topic,
  roomLinks,
  partner,
  lang,
  tab,
  title,
}: {
  demo?: string
  topic?: string
  roomLinks?: { id: string; date: number; title: string }[]
  partner: NonNullable<Room["partner"]>
  lang: Language
  tab: number
  title: string
}) {
  const ask = useAction(api.study.ask)
  const [draft, setDraft] = useState("")
  const [thread, setThread] = useState<
    {
      question: string
      answer?: string
      error?: boolean
      links?: { number: number; title: string; id: string; sequence?: number }[]
    }[]
  >([])
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const last = thread.at(-1)
  const busy = last && !last.answer && !last.error
  const question = draft.trim()
  const waiting = !roomLinks && partner.status === "pending"
  const starters = {
    en: [
      topic
        ? `What does this sermon teach about ${topic}?`
        : "What is the main point and what supports it?",
      demo
        ? "Compare faith in this sermon and another study in the collection."
        : "How does this teaching compare with earlier sermons?",
      "Which Bible passage supports the message, and how?",
    ],
    fr: [
      topic
        ? `Que dit le message sur ce thème « ${topic} » ?`
        : "Quelle est l’idée centrale et sur quoi repose-t-elle ?",
      demo
        ? "Compare la foi dans ce sermon et un autre de la collection."
        : "Comment ce message se compare-t-il aux précédents ?",
      "Quel passage biblique appuie le message et comment ?",
    ],
    es: [
      topic
        ? `¿Qué enseña el sermón sobre «${topic}»?`
        : "¿Cuál es la idea central y qué la respalda?",
      demo
        ? "Compara la fe en este sermón y otro de la colección."
        : "¿Cómo se compara esta enseñanza con sermones anteriores?",
      "¿Qué pasaje bíblico apoya el mensaje y cómo?",
    ],
  }[lang]
  const [prompt, thinking] = {
    en: ["Ask about this sermon…", "Thinking…"],
    fr: ["Posez une question sur ce message…", "Réflexion…"],
    es: ["Pregunta sobre este sermón…", "Pensando…"],
  }[lang]
  useEffect(() => {
    if (tab === 1 && thread.length && log.current)
      log.current.scrollTop = log.current.scrollHeight
  }, [thread, tab])
  async function submit() {
    if (!question || busy || waiting) return
    const previous = last?.answer
      ? { question: last.question, answer: last.answer.slice(0, 1200) }
      : undefined
    setDraft("")
    input.current?.focus()
    setThread([...thread, { question }])
    let answer
    try {
      answer = await ask({
        code: partner.code,
        linked: true,
        lang,
        question,
        previous,
      })
    } catch {
      answer = null
    }
    setThread([
      ...thread,
      answer
        ? typeof answer === "string"
          ? { question, answer }
          : { question, answer: answer.text, links: answer.links }
        : { question, error: true },
    ])
  }
  const [send, notice, offline, related, pending, unavailable, empty, current] =
    {
      en: [
        "Ask AI",
        "Questions search Supermemory when configured. Sends your question, previous exchange and sources to Cloudflare Workers AI. AI answers can contain mistakes.",
        "AI unavailable or limit reached. Open Connections to compare sermons.",
        "Earlier sermons · Supermemory",
        "Finding connections…",
        "Archive unavailable. Local study still works.",
        "No earlier matches.",
        "Current guide",
      ],
      fr: [
        "Demander à l’IA",
        "Recherche automatique dans Supermemory si disponible. Question, échange précédent et sources envoyés à Cloudflare Workers AI. Vérifiez les sources.",
        "IA indisponible ou limite atteinte. Consultez les liens.",
        "Messages précédents · Supermemory",
        "Recherche en cours…",
        "Archive indisponible. Étude locale disponible.",
        "Aucun lien trouvé.",
        "Guide actuel",
      ],
      es: [
        "Preguntar a la IA",
        "Búsqueda automática en Supermemory si está disponible. Se envían tu pregunta, el intercambio anterior y las fuentes a Cloudflare Workers AI. Verifica las fuentes.",
        "IA no disponible o límite alcanzado. Consulta las conexiones.",
        "Sermones anteriores · Supermemory",
        "Buscando conexiones…",
        "Archivo no disponible. Estudio local disponible.",
        "Sin coincidencias anteriores.",
        "Guía actual",
      ],
    }[lang]
  return (
    <>
      {tab === 1 && partner.ask && (
        <>
          <div className="chat-log" role="log" aria-label={send} ref={log}>
            {!thread.length && (
              <div className="chat-intro">
                <strong>{title}</strong>
                {waiting ? (
                  <p className="connecting">{pending}</p>
                ) : (
                  <div className="ask-options">
                    {starters.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setDraft(q.slice(0, 160))
                          input.current?.focus()
                        }}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {thread.map((turn, i) => (
              <div key={i}>
                <div className="chat-question">{turn.question}</div>
                <div className="chat-answer">
                  <strong>{send}</strong>
                  <div
                    className={
                      !turn.error && !turn.answer ? "connecting" : undefined
                    }
                  >
                    {turn.error ? offline : turn.answer || thinking}
                  </div>
                  {turn.links?.map((link) => (
                    <p key={link.number}>
                      <Link
                        className="text-link"
                        href={passageUrl(link.id, lang, link.sequence)}
                      >
                        [{link.number}] {sermonTitle(link, lang)}{" "}
                        {link.sequence && "#" + link.sequence} ↗
                      </Link>
                    </p>
                  ))}
                  {turn.answer?.includes("[1]") ||
                  turn.answer?.match(/\[[2-4]\]/) ? (
                    <small>
                      {!turn.links?.length &&
                        turn.answer.includes("[1]") &&
                        "[1] " + current + " · " + title}
                      {partner.related.map((item, index) => {
                        if (
                          turn.links?.some(
                            (link) => link.number === index + 2
                          ) ||
                          !turn.answer?.includes("[" + (index + 2) + "]")
                        )
                          return null
                        const guide = roomLinks?.find(
                          (link) =>
                            link.date === item.date && link.title === item.title
                        )
                        return (
                          <span key={item.date}>
                            {" "}
                            · [{index + 2}]{" "}
                            {guide ? (
                              <Link href={passageUrl(guide.id, lang)}>
                                {sermonTitle(guide, lang)} ↗
                              </Link>
                            ) : (
                              <span>
                                {sermonTitle(item, lang)} —{" "}
                                <q lang="en">{item.text}</q>
                              </span>
                            )}
                          </span>
                        )
                      })}
                    </small>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
          <form
            className="chat-compose"
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            <input
              ref={input}
              aria-label={prompt}
              placeholder={prompt}
              maxLength={160}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button
              className="primary"
              aria-label={send}
              disabled={!question || busy || waiting}
            >
              <ArrowUp size={20} />
            </button>
          </form>
          <small className="muted">{notice}</small>
        </>
      )}
      <div hidden={tab !== 2 || !!roomLinks}>
        <h3>{related}</h3>
        {partner.status === "pending" ? (
          <p>{pending}</p>
        ) : partner.status !== "accepted" ? (
          <p>{unavailable}</p>
        ) : (
          !partner.related.length && <p>{empty}</p>
        )}
        {partner.related.map((item) => (
          <ArchiveExcerpt key={item.date} item={item} lang={lang} />
        ))}
      </div>
    </>
  )
}
