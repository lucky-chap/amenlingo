import { useAction } from "convex/react"
import { api } from "@/convex/_generated/api"
import { ArrowUp } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { matches } from "@/lib/companion"
import type { Language, Room } from "@/lib/service"

const labels = {
  en: [
    "Sermon companion",
    "Ask about a topic or phrase",
    "Matching excerpts from this guide",
    "No matching excerpt. Try another keyword.",
  ],
  fr: [
    "Assistant du message",
    "Rechercher un thème ou une phrase",
    "Extraits correspondants du guide",
    "Aucun extrait. Essayez un autre mot.",
  ],
  es: [
    "Asistente del sermón",
    "Busca un tema o una frase",
    "Fragmentos de esta guía",
    "Sin resultados. Prueba otra palabra.",
  ],
}
export function Companion({
  room,
  lang,
  tab,
}: {
  room: Room
  lang: Language
  tab: number
}) {
  const [title, ask, results, empty] = labels[lang]
  const [query, setQuery] = useState("")
  const lines = [
    ...new Map(
      [...(room.teachings ?? []), ...(room.guide ?? [])].map((c) => [
        c.sequence,
        c,
      ])
    ).values(),
  ]
  const found = matches(query, lines, lang).slice(0, 3)
  return (
    <div>
      <div hidden={tab !== 3}>
        {tab === 3 && <h3>{title}</h3>}
        <label>
          {ask}
          <input
            type="search"
            maxLength={160}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      {room.partner && (
        <Partner
          key={room.partner.code}
          partner={room.partner}
          roomLinks={!!room.guideId}
          lang={lang}
          tab={tab}
          title={room.title}
        />
      )}
      {tab === 3 && query.trim() && (
        <div aria-live="polite">
          <p className="muted">{found.length ? results : empty}</p>
          {found.map((f) => (
            <p key={f.sequence}>
              <strong>
                #{f.sequence} · {f.words.join(", ")}
              </strong>
              <br />
              {f.text}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

function Partner({
  roomLinks,
  partner,
  lang,
  tab,
  title,
}: {
  roomLinks: boolean
  partner: NonNullable<Room["partner"]>
  lang: Language
  tab: number
  title: string
}) {
  const ask = useAction(api.study.ask)
  const [draft, setDraft] = useState("")
  const [thread, setThread] = useState<
    { question: string; answer?: string; error?: boolean }[]
  >([])
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const last = thread.at(-1)
  const busy = last && !last.answer && !last.error
  const question = draft.trim()
  const waiting = partner.status === "pending"
  const [prompt, thinking] = {
    en: ["Ask about this sermon…", "Thinking…"],
    fr: ["Posez une question sur ce message…", "Réflexion…"],
    es: ["Pregunta sobre este sermón…", "Pensando…"],
  }[lang]
  useEffect(() => {
    if (tab === 1 && log.current)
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
        lang,
        question,
        previous,
      })
    } catch {
      answer = null
    }
    setThread([
      ...thread,
      answer ? { question, answer } : { question, error: true },
    ])
  }
  const [send, notice, offline, related, pending, unavailable, empty, current] =
    {
      en: [
        "Ask AI",
        "Questions search Supermemory when configured. Sends your question, previous exchange and sources to Cloudflare Workers AI. AI answers can contain mistakes.",
        "AI unavailable or limit reached. Try Search.",
        "Earlier sermons · Supermemory",
        "Finding connections…",
        "Archive unavailable. Local study still works.",
        "No earlier matches.",
        "Current guide",
      ],
      fr: [
        "Demander à l’IA",
        "Recherche automatique dans Supermemory si disponible. Question, échange précédent et sources envoyés à Cloudflare Workers AI. Vérifiez les sources.",
        "IA indisponible ou limite atteinte. Consultez les extraits.",
        "Messages précédents · Supermemory",
        "Recherche en cours…",
        "Archive indisponible. Étude locale disponible.",
        "Aucun lien trouvé.",
        "Guide actuel",
      ],
      es: [
        "Preguntar a la IA",
        "Búsqueda automática en Supermemory si está disponible. Se envían tu pregunta, el intercambio anterior y las fuentes a Cloudflare Workers AI. Verifica las fuentes.",
        "IA no disponible o límite alcanzado. Consulta los fragmentos.",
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
                <p>{waiting ? pending : prompt}</p>
              </div>
            )}
            {thread.map((turn, i) => (
              <div key={i}>
                <div className="chat-question">{turn.question}</div>
                <div className="chat-answer">
                  <strong>{send}</strong>
                  <div>{turn.error ? offline : turn.answer || thinking}</div>
                  {turn.answer?.includes("[1]") ||
                  turn.answer?.match(/\[[2-4]\]/) ? (
                    <small>
                      {turn.answer.includes("[1]") &&
                        "[1] " + current + " · " + title}
                      {partner.related.map(
                        (item, index) =>
                          turn.answer?.includes("[" + (index + 2) + "]") && (
                            <span key={item.date}>
                              {" "}
                              · [{index + 2}] {item.title}
                            </span>
                          )
                      )}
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
          <p key={item.date}>{item.title}</p>
        ))}
      </div>
    </>
  )
}
