import { useAction } from "convex/react"
import { api } from "@/convex/_generated/api"
import { useState } from "react"
import {
  connections,
  historyKey as key,
  matches,
  readHistory,
  remember,
  type Guide,
} from "@/lib/companion"
import type { Language, Room } from "@/lib/service"

const labels = {
  en: [
    "Sermon companion",
    "Ask about a topic or phrase",
    "Matching excerpts from this guide",
    "No matching excerpt. Try another keyword.",
    "Sermon memory",
    "Keep up to 20 guides in this browser beyond room expiry. Anyone using this profile can read them.",
    "Remember this guide",
    "Open saved guides",
    "Earlier connections",
    "This sermon",
    "Forget",
    "Close",
    "Browser storage unavailable or invalid.",
    "No earlier matches yet.",
    "Saved guides",
    "Clear all guides",
  ],
  fr: [
    "Assistant du message",
    "Rechercher un thème ou une phrase",
    "Extraits correspondants du guide",
    "Aucun extrait. Essayez un autre mot.",
    "Mémoire des messages",
    "Gardez jusqu’à 20 guides dans ce navigateur après expiration. Toute personne utilisant ce profil peut les lire.",
    "Mémoriser ce guide",
    "Ouvrir les guides",
    "Liens avec les messages précédents",
    "Ce message",
    "Oublier",
    "Fermer",
    "Stockage indisponible ou invalide.",
    "Aucun lien trouvé.",
    "Guides enregistrés",
    "Tout effacer",
  ],
  es: [
    "Asistente del sermón",
    "Busca un tema o una frase",
    "Fragmentos de esta guía",
    "Sin resultados. Prueba otra palabra.",
    "Memoria de sermones",
    "Guarda hasta 20 guías en este navegador tras el cierre. Cualquiera que use este perfil puede leerlas.",
    "Guardar esta guía",
    "Abrir guías guardadas",
    "Conexiones anteriores",
    "Este mensaje",
    "Olvidar",
    "Cerrar",
    "Almacenamiento no disponible o inválido.",
    "Sin conexiones anteriores.",
    "Guías guardadas",
    "Borrar todas",
  ],
}
export function Companion({ room, lang }: { room: Room; lang: Language }) {
  const [
    title,
    ask,
    results,
    empty,
    memory,
    note,
    save,
    open,
    related,
    today,
    forget,
    close,
    error,
    none,
    list,
    clear,
  ] = labels[lang]
  const [query, setQuery] = useState("")
  const [history, setHistory] = useState<Guide[] | null>(null)
  const [failed, fail] = useState(false)
  const lines = [
    ...new Map(
      [...(room.teachings ?? []), ...(room.guide ?? [])].map((c) => [
        c.sequence,
        c,
      ])
    ).values(),
  ]
  const current = {
    code: room.partner?.code,
    title: room.title,
    date: room.serviceDate ?? 0,
    lines,
  }
  const found = matches(query, lines, lang).slice(0, 3)
  function update(action?: (old: Guide[]) => Guide[]) {
    try {
      const old = readHistory(localStorage.getItem(key))
      const next = action ? action(old) : old
      if (action) localStorage.setItem(key, JSON.stringify(next))
      setHistory(next)
      fail(false)
    } catch {
      fail(true)
    }
  }
  const links = history ? connections(current, history, lang) : []
  return (
    <div>
      <h3>{title}</h3>
      <label>
        {ask}
        <input
          type="search"
          maxLength={160}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {!room.partner && room.serviceDate !== undefined && (
        <p className="muted">
          {
            {
              en: "This service used a standard guide. For Earlier sermons · Supermemory and Ask AI, choose Create a connected study guide when hosting.",
              fr: "Guide standard. Pour accéder aux sermons précédents et à l’IA, choisissez un guide connecté à la création du culte.",
              es: "Guía estándar. Para ver sermones anteriores y consultar la IA, elige una guía conectada al crear el servicio.",
            }[lang]
          }
        </p>
      )}
      {room.partner && (
        <Partner
          key={room.partner.code}
          partner={room.partner}
          lang={lang}
          query={query}
          source={lines.map((c) => c.en)}
        />
      )}
      {query.trim() && (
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
      {room.serviceDate !== undefined && (
        <>
          <h3>{memory}</h3>
          <p className="muted">{note}</p>
          <div className="actions">
            {!!lines.length &&
              !history?.some((g) => g.date === current.date) && (
                <button
                  className="outline"
                  onClick={() =>
                    update((old) =>
                      remember(old, {
                        ...current,
                        note: old.find((g) => g.date === current.date)?.note,
                      })
                    )
                  }
                >
                  {save}
                </button>
              )}
            <button
              className="text-link"
              onClick={() => (history ? setHistory(null) : update())}
            >
              {history ? close : open}
            </button>
          </div>
          <a href="/recent" className="text-link">
            {
              {
                en: "Recent sermons & notes",
                fr: "Sermons récents et notes",
                es: "Sermones recientes y notas",
              }[lang]
            }
          </a>
          {failed && <p role="alert">{error}</p>}
          {history && (
            <>
              <h3>{related}</h3>
              {!links.length && <p>{none}</p>}
              {links.map((l) => (
                <div key={l.date}>
                  <strong>
                    {l.title} ·{" "}
                    {new Date(l.date).toLocaleDateString(lang, {
                      dateStyle: "medium",
                    })}
                  </strong>
                  <p lang={l.language}>{l.then}</p>
                  <p>
                    {today} · <strong lang="en">{l.topic}</strong>
                    <br />
                    <span lang={l.language}>{l.now}</span>
                  </p>
                </div>
              ))}
              <h3>
                {list} ({history.length}/20)
              </h3>
              {history.map((g) => (
                <details key={g.date}>
                  <summary>
                    {g.title} · {new Date(g.date).toLocaleDateString(lang)}
                  </summary>
                  {g.note && <p>{g.note}</p>}
                  {g.lines.map((c) => (
                    <p key={c.sequence} lang={c[lang] ? lang : "en"}>
                      #{c.sequence} {c[lang] ?? c.en}
                    </p>
                  ))}
                  <button
                    className="text-link"
                    onClick={() =>
                      update((old) => old.filter((x) => x.date !== g.date))
                    }
                  >
                    {forget}
                  </button>
                </details>
              ))}
              {!!history.length && (
                <button
                  className="text-link"
                  onClick={() => {
                    if (window.confirm(clear + "?")) update(() => [])
                  }}
                >
                  {clear}
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

function Partner({
  partner,
  lang,
  query,
  source,
}: {
  partner: NonNullable<Room["partner"]>
  lang: Language
  query: string
  source: string[]
}) {
  const ask = useAction(api.study.ask)
  const [answers, setAnswers] = useState(new Map<string, string>())
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState("")
  const question = query.trim()
  const key = question.toLowerCase().replace(/\s+/g, " ")
  const [send, notice, offline, related, pending, unavailable, empty, current] =
    {
      en: [
        "Ask AI",
        "Sends your question and excerpts to Groq. Check answers against the sources.",
        "AI unavailable or limit reached. Use the local matches below.",
        "Earlier sermons · Supermemory",
        "Finding connections…",
        "Archive unavailable. Local study still works.",
        "No earlier matches.",
        "Current guide",
      ],
      fr: [
        "Demander à l’IA",
        "Question et extraits envoyés à Groq. Vérifiez les sources.",
        "IA indisponible ou limite atteinte. Consultez les extraits.",
        "Messages précédents · Supermemory",
        "Recherche en cours…",
        "Archive indisponible. Étude locale disponible.",
        "Aucun lien trouvé.",
        "Guide actuel",
      ],
      es: [
        "Preguntar a la IA",
        "Se envían tu pregunta y fragmentos a Groq. Verifica las fuentes.",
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
      {partner.ask && (
        <>
          <p className="muted">{notice}</p>
          <button
            className="outline"
            disabled={
              !key || busy || answers.has(key) || partner.status === "pending"
            }
            onClick={async () => {
              setBusy(true)
              setFailed("")
              try {
                const answer = await ask({ code: partner.code, lang, question })
                if (answer) setAnswers((old) => new Map(old).set(key, answer))
                else setFailed(key)
              } catch {
                setFailed(key)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? "…" : send}
          </button>
          <div aria-live="polite">
            {answers.has(key) ? (
              <>
                <p>{answers.get(key)}</p>
                <details>
                  <summary>[1] {current}</summary>
                  {source.map((line, i) => (
                    <p key={i} lang="en">
                      {line}
                    </p>
                  ))}
                </details>
              </>
            ) : failed === key && key ? (
              <p>{offline}</p>
            ) : null}
          </div>
        </>
      )}
      <h3>{related}</h3>
      {partner.status === "pending" ? (
        <p>{pending}</p>
      ) : partner.status !== "accepted" ? (
        <p>{unavailable}</p>
      ) : (
        !partner.related.length && <p>{empty}</p>
      )}
      {partner.related.map((item, i) => (
        <div key={item.date}>
          <strong>
            [{i + 2}] {item.title} ·{" "}
            {new Date(item.date).toLocaleDateString(lang, {
              dateStyle: "medium",
            })}
          </strong>
          <p lang="en">{item.text}</p>
        </div>
      ))}
    </>
  )
}
