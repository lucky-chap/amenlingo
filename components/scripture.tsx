import { StudyLoading } from "@/components/study-loading"
import { useEffect, useState } from "react"
import { BookOpen } from "lucide-react"
import {
  editions,
  editionFor,
  parsePin,
  previewEnd,
  label,
  passages,
  selectVerses,
  type Passage,
} from "@/lib/scripture"
import type { Caption, Language, Room } from "@/lib/service"

const copy = {
  en: {
    heading: "Scripture",
    error: "Passage unavailable.",
    retry: "Try again",
    version: "Bible version",
    follow: "Service default",
    pin: "Pinned",
  },
  fr: {
    heading: "Lecture biblique",
    error: "Passage indisponible.",
    retry: "Réessayer",
    version: "Version biblique",
    follow: "Choix du culte",
    pin: "Épinglé",
  },
  es: {
    heading: "Lectura bíblica",
    error: "Pasaje no disponible.",
    retry: "Reintentar",
    version: "Versión bíblica",
    follow: "Versión del culto",
    pin: "Fijado",
  },
}

type Props = { passage: Passage; lang: Language; edition: string }
function PassageText({ passage, lang, edition }: Props) {
  const { book, chapter, start } = passage
  const last = previewEnd(passage)
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<ReturnType<typeof selectVerses> | null>()
  const strings = copy[lang]
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10000)
    let active = true
    fetch(
      `https://api.getbible.net/v2/${edition}/${book + 1}/${chapter}.json`,
      {
        signal: controller.signal,
        referrerPolicy: "no-referrer",
        credentials: "omit",
      }
    )
      .then((response) => response.json())
      .then((data) =>
        selectVerses(data, { book, chapter, start, last }, lang, edition)
      )
      .then((verses) => {
        if (active) setResult(verses)
      })
      .catch(() => {
        if (active) setResult(null)
      })
      .finally(() => clearTimeout(timer))
    return () => {
      active = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [book, chapter, start, last, lang, attempt, edition])
  if (result === undefined) return <StudyLoading lang={lang} view="passage" />
  if (!result)
    return (
      <p role="status">
        {strings.error}{" "}
        <button
          className="text-link"
          onClick={() => {
            setResult(undefined)
            retry(attempt + 1)
          }}
        >
          {strings.retry}
        </button>
      </p>
    )
  return (
    <div className="verse-text">
      <small>{editions[lang][edition]} · GetBible</small>
      {last < passage.last && (
        <p className="muted">
          {
            {
              en: "Chapter preview · Showing verses 1–3 because no verse was specified.",
              fr: "Aperçu du chapitre · Versets 1 à 3, car aucun verset précis n’a été indiqué.",
              es: "Vista previa del capítulo · Versículos 1–3 porque no se indicó un versículo específico.",
            }[lang]
          }
        </p>
      )}
      {result.map((v) => (
        <p key={v.verse}>
          <sup>{v.verse}</sup> {v.text}
        </p>
      ))}
    </div>
  )
}

function Entry({
  passage,
  lang,
  edition,
  pinned,
  current,
}: Props & { pinned: boolean; current: boolean }) {
  const [open, setOpen] = useState(current)
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {pinned && copy[lang].pin + " · "}
        {label(passage, lang)}
      </summary>
      {open && (
        <PassageText
          key={edition}
          edition={edition}
          passage={passage}
          lang={lang}
        />
      )}
    </details>
  )
}

export function Scripture({
  tabbed = false,
  captions,
  earlier,
  through,
  settings,
  lang,
  size,
}: {
  tabbed?: boolean
  earlier?: string[]
  captions: Caption[]
  through: number
  settings?: Room["scripture"]
  lang: Language
  size: number
}) {
  const [preferences, setPreferences] = useState(() => {
    const prefs: Partial<Record<Language, string>> = {}
    for (const key of ["en", "fr", "es"] as const) {
      try {
        prefs[key] = localStorage.getItem("sermonbridge.bible." + key) ?? ""
      } catch {
        break
      }
    }
    return prefs
  })
  const [selected, select] = useState("")
  const service = editionFor(lang, settings?.[lang])
  const preference = preferences[lang]
  const chosen =
    preference && Object.hasOwn(editions[lang], preference) ? preference : ""
  const edition = editionFor(lang, chosen, service)
  const pin = parsePin(settings?.pin ?? "")
  const refs = earlier
    ? []
    : passages(captions, through).filter((p) => p.id !== pin?.id)
  if (pin) refs.unshift(pin)
  const seen = new Set(refs.map((p) => p.id))
  for (const name of earlier?.slice().reverse() ?? []) {
    const p = parsePin(name)
    if (p && !seen.has(p.id)) {
      refs.push(p)
      seen.add(p.id)
    }
  }
  if (!refs.length) return null
  const active = refs.find((p) => p.id === selected) ?? refs[0]
  return (
    <aside className="scripture" style={{ fontSize: 16 + size * 3 }}>
      <h2>
        <BookOpen size={18} aria-hidden />
        {tabbed
          ? {
              en: "Reference Scripture",
              fr: "Passages bibliques de référence",
              es: "Escrituras de referencia",
            }[lang]
          : copy[lang].heading}
      </h2>
      <label>
        {copy[lang].version}
        <select
          value={chosen}
          onChange={(event) => {
            const id = event.target.value
            setPreferences({ ...preferences, [lang]: id })
            try {
              localStorage.setItem("sermonbridge.bible." + lang, id)
            } catch {
              /* Keep the in-memory choice when storage is disabled. */
            }
          }}
        >
          <option value="">
            {copy[lang].follow} · {editions[lang][service]}
          </option>
          {Object.entries(editions[lang]).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {tabbed ? (
        <>
          <div className="passage-tabs">
            {refs.map((p) => (
              <button
                key={p.id}
                aria-pressed={active.id === p.id}
                onClick={() => select(p.id)}
              >
                {label(p, lang)}
              </button>
            ))}
          </div>
          <PassageText
            key={active.id + edition}
            passage={active}
            lang={lang}
            edition={edition}
          />
        </>
      ) : (
        refs.map((p, i) => (
          <Entry
            current={i === 0}
            key={p.id + String(i === 0)}
            edition={edition}
            pinned={pin?.id === p.id}
            passage={p}
            lang={lang}
          />
        ))
      )}
    </aside>
  )
}
