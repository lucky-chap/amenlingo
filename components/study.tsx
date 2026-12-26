import { Companion } from "./companion"
import { Bookmark, Check } from "lucide-react"
import { useState } from "react"
import { highlights } from "@/lib/study"
import type { Room, Caption, Language } from "@/lib/service"
const copy = {
  en: {
    title: "Study guide",
    teachings: "Key teachings",
    summary: "Sermon highlights",
    save: "Save caption",
    saved: "Saved in this tab",
    reflect: "For reflection",
    questions: [
      "Which words stood out to you, and why?",
      "How could you put one teaching into practice this week?",
    ],
    download: "Download guide",
    share: "Copy service link",
    done: "Link copied",
    empty: "No excerpts available in this language.",
    note: "Selected captions. Personal saves stay in this tab until you leave. The link expires with the room.",
  },
  fr: {
    title: "Guide d’étude",
    teachings: "Enseignements clés",
    summary: "Extraits du message",
    save: "Enregistrer le sous-titre",
    saved: "Enregistré dans cet onglet",
    reflect: "Pour réfléchir",
    questions: [
      "Quelles paroles vous ont marqué et pourquoi ?",
      "Comment appliquer un enseignement cette semaine ?",
    ],
    download: "Télécharger le guide",
    share: "Copier le lien du culte",
    done: "Lien copié",
    empty: "Aucun extrait disponible dans cette langue.",
    note: "Extraits des sous-titres. Vos favoris restent dans cet onglet jusqu’à votre départ. Le lien expire avec la salle.",
  },
  es: {
    title: "Guía de estudio",
    teachings: "Enseñanzas clave",
    summary: "Pasajes destacados",
    save: "Guardar subtítulo",
    saved: "Guardado en esta pestaña",
    reflect: "Para reflexionar",
    questions: [
      "¿Qué palabras te llamaron la atención y por qué?",
      "¿Cómo puedes poner en práctica una enseñanza esta semana?",
    ],
    download: "Descargar guía",
    share: "Copiar enlace del culto",
    done: "Enlace copiado",
    empty: "No hay fragmentos disponibles en este idioma.",
    note: "Selección de subtítulos. Tus favoritos se conservan en esta pestaña hasta que salgas. El enlace caduca con la sala.",
  },
}
export function SaveCaption({
  line,
  saved,
  save,
  lang,
}: {
  line: Caption
  saved: Caption[]
  save: (next: Caption[]) => void
  lang: Language
}) {
  const active = saved.some((c) => c.sequence === line.sequence)
  return (
    <button
      className="text-link save-caption"
      aria-pressed={active}
      onClick={() =>
        save(
          active
            ? saved.filter((c) => c.sequence !== line.sequence)
            : [...saved, line]
        )
      }
    >
      {active ? <Check size={16} /> : <Bookmark size={16} />}
      {active ? copy[lang].saved : copy[lang].save}
    </button>
  )
}
export function Study({
  room,
  lang,
  saved,
  size,
  share,
}: {
  room: Room
  lang: Language
  saved: Caption[]
  size: number
  share: boolean
}) {
  const t = copy[lang]
  const [link, setLink] = useState("")
  const excerpts = highlights(room.guide ?? [], lang).map((c) => c.text)
  const teachings = room.teachings?.map((c) => c[lang] ?? c.en) ?? []
  const sections = [
    { heading: t.summary, items: excerpts.length ? excerpts : [t.empty] },
    ...(teachings.length ? [{ heading: t.teachings, items: teachings }] : []),
    { heading: t.reflect, items: t.questions },
    ...(saved.length
      ? [{ heading: t.saved, items: saved.map((c) => c[lang] ?? c.en) }]
      : []),
  ]
  const text = [
    room.title,
    ...sections.map((s) => [s.heading, ...s.items].join("\n\n")),
  ].join("\n\n")
  return (
    <section className="study card" style={{ fontSize: 16 + size * 3 }}>
      <h2>{t.title}</h2>
      <Companion key={lang} room={room} lang={lang} />
      {sections.map((s) => (
        <div key={s.heading}>
          <h3>{s.heading}</h3>
          {s.items.map((item, i) => (
            <p key={i}>{item}</p>
          ))}
        </div>
      ))}
      {share && <p className="muted">{t.note}</p>}
      <div className="actions">
        <a
          className="button primary"
          download={"sermon-" + lang + ".txt"}
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}
        >
          {t.download}
        </a>
        {share && (
          <button
            className="outline"
            onClick={async () => {
              const url =
                location.origin +
                location.pathname.replace("/host/", "/listen/")
              try {
                await navigator.clipboard.writeText(url)
                setLink("ok")
              } catch {
                setLink(url)
              }
            }}
          >
            {link === "ok" ? t.done : t.share}
          </button>
        )}
      </div>
      {link && link !== "ok" && (
        <input
          readOnly
          aria-label={t.share}
          value={link}
          onFocus={(e) => e.target.select()}
        />
      )}
    </section>
  )
}
