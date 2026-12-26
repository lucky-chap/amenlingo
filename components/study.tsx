import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { FunctionReturnType } from "convex/server"
import { Scripture } from "./scripture"
import { serviceReferences } from "@/lib/scripture"
import { studyThemes } from "@/lib/companion"
import Link from "next/link"
import { Companion } from "./companion"
import { Bookmark, Check, X } from "lucide-react"
import { useRef, useState } from "react"
import type { Room, Caption, Language } from "@/lib/service"
const copy = {
  en: {
    begin: "Begin your study",
    intro:
      "Choose one idea from the sermon. Explain it in your own words as if you were sharing it with someone who missed the service.",
    selected:
      "Read the first teaching above twice. What does it invite you to believe or do? Put that invitation into your own words.",
    deeper: "Look more closely",
    context:
      "Recall the passage or example that helped you understand this idea. What changes when you consider what came before and after it?",
    practice: "Put it into practice",
    action:
      "Think of a conversation you expect to have this week. How might this teaching change what you say or how you listen? Choose one action and a time to try it.",
    more: "Continue reading",
    close: "Close",

    title: "Study guide",
    teachings: "Key teachings",
    save: "Save caption",
    saved: "Saved in this tab",
    reflect: "For reflection",
    questions: [
      "Which words stood out to you, and why?",
      "How could you put one teaching into practice this week?",
    ],
    download: "Download guide",
    share: "Copy guide link",
    done: "Link copied",
  },
  fr: {
    begin: "Pour commencer",
    intro:
      "Choisissez une idée du message. Expliquez-la avec vos propres mots à une personne qui a manqué le culte.",
    selected:
      "Relisez deux fois le premier enseignement ci-dessus. Que vous invite-t-il à croire ou à faire ? Reformulez cette invitation.",
    deeper: "Pour approfondir",
    context:
      "Repensez au passage ou à l’exemple qui vous a éclairé. Que change le contexte de ce passage ?",
    practice: "Mise en pratique",
    action:
      "Pensez à une conversation prévue cette semaine. Comment cet enseignement pourrait-il changer votre façon de parler ou d’écouter ? Choisissez une action et un moment pour la réaliser.",
    more: "Continuer la lecture",
    close: "Fermer",

    title: "Guide d’étude",
    teachings: "Enseignements clés",
    save: "Enregistrer le sous-titre",
    saved: "Enregistré dans cet onglet",
    reflect: "Pour réfléchir",
    questions: [
      "Quelles paroles vous ont marqué et pourquoi ?",
      "Comment appliquer un enseignement cette semaine ?",
    ],
    download: "Télécharger le guide",
    share: "Copier le lien du guide",
    done: "Lien copié",
  },
  es: {
    begin: "Para empezar",
    intro:
      "Elige una idea del sermón. Explícala con tus propias palabras a alguien que no pudo asistir al servicio.",
    selected:
      "Lee dos veces la primera enseñanza. ¿Qué te invita a creer o hacer? Expresa esa invitación con tus propias palabras.",
    deeper: "Para profundizar",
    context:
      "Recuerda el pasaje o ejemplo que te ayudó a entender esta idea. ¿Qué cambia al considerar lo que viene antes y después?",
    practice: "Ponlo en práctica",
    action:
      "Piensa en una conversación que tendrás esta semana. ¿Cómo podría cambiar esta enseñanza tu forma de hablar o escuchar? Elige una acción y un momento para realizarla.",
    more: "Seguir leyendo",
    close: "Cerrar",

    title: "Guía de estudio",
    teachings: "Enseñanzas clave",
    save: "Guardar subtítulo",
    saved: "Guardado en esta pestaña",
    reflect: "Para reflexionar",
    questions: [
      "¿Qué palabras te llamaron la atención y por qué?",
      "¿Cómo puedes poner en práctica una enseñanza esta semana?",
    ],
    download: "Descargar guía",
    share: "Copiar enlace de la guía",
    done: "Enlace copiado",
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
type Published = NonNullable<FunctionReturnType<typeof api.study.detail>>
type StudyProps = {
  room: Room
  lang: Language
  saved: Caption[]
  size: number
  share: boolean
}
export function Study(props: StudyProps) {
  return props.room.guideId ? (
    <PublishedStudy {...props} id={props.room.guideId} />
  ) : (
    <GuideView {...props} />
  )
}
function PublishedStudy(props: StudyProps & { id: string }) {
  const detail = useQuery(api.study.detail, { id: props.id })
  return (
    <GuideView
      {...props}
      room={detail ?? props.room}
      published={detail ?? undefined}
    />
  )
}
export function GuideView({
  published,
  room,
  lang,
  saved,
  size,
  share,
}: StudyProps & { published?: Published }) {
  const t = copy[lang]
  const [link, setLink] = useState("")
  const teachings = room.teachings?.map((c) => c[lang] ?? c.en) ?? []
  const [tab, setTab] = useState(0)
  const tabs = {
    en: ["Study guide", "Ask AI", "Connections", "Search", "Scripture"],
    fr: ["Guide d’étude", "Demander à l’IA", "Liens", "Recherche", "Écritures"],
    es: [
      "Guía de estudio",
      "Preguntar a la IA",
      "Conexiones",
      "Buscar",
      "Escrituras",
    ],
  }[lang]
  const dialog = useRef<HTMLDialogElement>(null)
  const refs = serviceReferences(room)
  const passages = [
    ...new Set([room.scripture?.pin, ...refs].filter(Boolean)),
  ].join(" · ")
  const study = published?.study?.[lang]
  const themes = studyThemes(room.guide ?? [], lang)
  const focus = themes.join(" · ") || room.title
  const reference = room.scripture?.pin || refs[0]
  const first =
    teachings[0] ??
    (themes.length
      ? {
          en: `As you revisit “${room.title}”, listen for how the preacher develops the theme of ${focus}. What problem does the message address, and what response does it invite?`,
          fr: `En reprenant « ${room.title} », suivez le thème de ${focus}. À quel problème le message répond-il ? Quelle réponse propose-t-il ?`,
          es: `Al repasar «${room.title}», sigue el tema de ${focus}. ¿Qué problema aborda el mensaje y qué respuesta propone?`,
        }[lang]
      : reference
        ? {
            en: `Read ${reference} alongside “${room.title}”. What connection did the preacher make between this passage and the message?`,
            fr: `Relisez ${reference}. Quel lien avec « ${room.title} » le prédicateur a-t-il fait ?`,
            es: `Lee ${reference}. ¿Cómo relacionó el predicador este pasaje con «${room.title}»?`,
          }[lang]
        : t.intro)
  const context = reference
    ? {
        en: `Read ${reference} in context. Who is speaking and to whom? Identify the phrase that most closely supports the preacher’s point. Which part is an application to our lives today?`,
        fr: `Lisez ${reference} dans son contexte. Qui parle et à qui ? Quelle phrase soutient le message ? Quelle partie relève de son application à nos vies ?`,
        es: `Lee ${reference} en su contexto. ¿Quién habla y a quién? ¿Qué frase apoya el mensaje? ¿Qué parte es una aplicación a nuestra vida actual?`,
      }[lang]
    : t.context
  const lead = {
    en: "What the preacher taught",
    fr: "Le message du prédicateur",
    es: "La enseñanza del predicador",
  }[lang]
  const empty = {
    en: "No teaching was captured for this service.",
    fr: "Aucun enseignement enregistré.",
    es: "No se registraron enseñanzas.",
  }[lang]
  const sections = study
    ? [lead, t.teachings, t.deeper, t.practice, t.reflect].map(
        (heading, i) => ({ heading, items: [study[i]] })
      )
    : [
        {
          heading: lead,
          items: [room.guide?.length || teachings.length ? first : empty],
        },
        {
          heading: t.begin,
          items: [teachings.length ? t.selected : t.questions[0]],
        },
        ...(teachings.length > 1
          ? [{ heading: t.teachings, items: teachings.slice(1) }]
          : []),
        { heading: t.deeper, items: [context] },
        { heading: t.practice, items: [t.action] },
        { heading: t.reflect, items: t.questions },
      ]
  const connection = published?.links[0]
  if (connection)
    sections.push({
      heading: tabs[2],
      items: [
        {
          en: `Compare this message with “${connection.title}”. ${connection.reason === "Supermemory" ? "" : `Start with ${connection.reason}. `}What does each speaker ask you to do? Where does this sermon take the idea further?`,
          fr: `Comparez ce message à « ${connection.title} ». Quel appel retrouve-t-on dans les deux messages ? Quelle nouvelle perspective apparaît ici ?`,
          es: `Compara este mensaje con «${connection.title}». ¿Qué invitación comparten ambos mensajes? ¿Qué nueva perspectiva aporta este sermón?`,
        }[lang],
      ],
    })
  const downloadable = [
    ...sections,
    ...(passages ? [{ heading: tabs[4], items: [passages] }] : []),
    ...(saved.length
      ? [{ heading: t.saved, items: saved.map((c) => c[lang] ?? c.en) }]
      : []),
  ]
  const text = [
    room.title,
    ...downloadable.map((s) => [s.heading, ...s.items].join("\n\n")),
  ].join("\n\n")
  const long =
    sections.flatMap((section) => section.items).join(" ").length > 420
  const fullStudy = sections.map((section) => (
    <div key={section.heading}>
      <h3>{section.heading}</h3>
      {section.items.map((item, i) => (
        <p key={i}>{item}</p>
      ))}
    </div>
  ))
  return (
    <section className="study card" style={{ fontSize: 16 + size * 3 }}>
      <h2>{t.title}</h2>
      <div className="languages guide-tabs" role="group" aria-label={t.title}>
        {tabs.map((label, i) =>
          (i === 1 && !room.partner?.ask) ||
          (i === 2 && !room.partner && !published) ||
          (i === 4 && !passages) ? null : (
            <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
              {label}
            </button>
          )
        )}
      </div>
      <Companion key={lang} room={room} lang={lang} tab={tab} />
      {tab === 4 && (
        <Scripture
          tabbed
          captions={room.captions}
          earlier={refs}
          through={Infinity}
          settings={room.scripture}
          lang={lang}
          size={size}
        />
      )}
      {tab === 2 && published && (
        <div className="connections">
          <h3>
            {
              {
                en: "Shared passages and themes",
                fr: "Passages et thèmes communs",
                es: "Pasajes y temas comunes",
              }[lang]
            }
          </h3>
          {published.links.map((link, index) => {
            const earlier = link.preview[lang]
            const [practice, compare, open, missing] = {
              en: [
                "Practice",
                "How does each sermon put this teaching into practice? What changes when you read them together?",
                "Open earlier guide",
                "Open the guide to explore its study prompts.",
              ],
              fr: [
                "Mise en pratique",
                "Comment chaque message applique-t-il cet enseignement ? Que découvrez-vous en les lisant ensemble ?",
                "Lire le guide précédent",
                "Ouvrez le guide pour voir ses questions.",
              ],
              es: [
                "Aplicación",
                "¿Cómo aplica cada sermón esta enseñanza? ¿Qué descubres al leerlos juntos?",
                "Abrir guía anterior",
                "Abre la guía para ver sus preguntas.",
              ],
            }[lang]
            return (
              <details className="comparison" key={link.id} open={index === 0}>
                <summary>
                  {link.title}
                  <small>
                    {[...link.shared, link.theme].filter(Boolean).join(" · ") ||
                      link.reason}
                  </small>
                </summary>
                <div className="pair">
                  {[
                    { title: link.title, ...earlier },
                    {
                      title: room.title,
                      teaching: sections[0].items[0],
                      practice: study?.[3],
                    },
                  ].map((item, i) => (
                    <article key={i}>
                      <h4>{item.title}</h4>
                      <p>{item.teaching || missing}</p>
                      {item.practice && (
                        <>
                          <strong>{practice}</strong>
                          <p>{item.practice}</p>
                        </>
                      )}
                    </article>
                  ))}
                </div>
                <p>{compare}</p>
                <Link href={"/recent/" + link.id}>{open} ↗</Link>
              </details>
            )
          })}
          {published.partner.related
            .filter(
              (item) =>
                !published.links.some((link) => link.title === item.title)
            )
            .map((item) => (
              <p key={item.date}>{item.title}</p>
            ))}
          {!published.links.length && !published.partner.related.length && (
            <p>
              {
                {
                  en: "No earlier matches yet.",
                  fr: "Aucun lien pour le moment.",
                  es: "Sin coincidencias anteriores.",
                }[lang]
              }
            </p>
          )}
        </div>
      )}
      <div hidden={tab !== 0}>
        {study && (
          <small className="muted">
            {
              {
                en: "AI-assisted study · Check against Scripture",
                fr: "Étude assistée par IA · Vérifiez les Écritures",
                es: "Estudio con IA · Verifica las Escrituras",
              }[lang]
            }
          </small>
        )}
        {long ? (
          <>
            <h3>{sections[0].heading}</h3>
            <p>{sections[0].items[0]}</p>
            {passages && (
              <button className="reference-link" onClick={() => setTab(4)}>
                {[room.scripture?.pin, ...refs]
                  .filter(Boolean)
                  .slice(0, 3)
                  .join(" · ")}
              </button>
            )}
            <button
              className="text-link"
              onClick={() => dialog.current?.showModal()}
            >
              {t.more}
            </button>
            <dialog ref={dialog} className="study-reader" aria-label={t.title}>
              <header>
                <strong>{t.title}</strong>
                <button onClick={() => dialog.current?.close()}>
                  <X size={18} />
                  {t.close}
                </button>
              </header>
              <article>
                <h2>{room.title}</h2>
                {fullStudy}
              </article>
            </dialog>
          </>
        ) : (
          fullStudy
        )}
        {published && (
          <PrivateNotes
            key={published.guideId}
            id={published.guideId}
            lang={lang}
          />
        )}
        {published && (
          <Link className="library-link" href="/recent">
            {
              {
                en: "Browse public guides",
                fr: "Guides publics",
                es: "Guías públicas",
              }[lang]
            }{" "}
            ↗
          </Link>
        )}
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
                  (room.guideId ? "/recent/" + room.guideId : location.pathname)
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
      </div>
    </section>
  )
}

function PrivateNotes({ id, lang }: { id: string; lang: Language }) {
  const key = "sermonbridge.notes." + id
  const [failed, setFailed] = useState(false)
  const [value, setValue] = useState("")
  const [label, error] = {
    en: ["My notes · This browser only", "Could not access browser storage."],
    fr: [
      "Mes notes · Ce navigateur uniquement",
      "Stockage du navigateur indisponible.",
    ],
    es: ["Mis notas · Solo en este navegador", "Almacenamiento no disponible."],
  }[lang]
  return (
    <details
      className="guide-notes"
      onToggle={(event) => {
        if (event.currentTarget.open && !failed)
          try {
            setValue(localStorage.getItem(key) ?? "")
          } catch {
            setFailed(true)
          }
      }}
    >
      <summary>{label}</summary>
      <textarea
        rows={4}
        aria-label={label}
        value={value}
        maxLength={8000}
        onChange={(e) => {
          setValue(e.target.value)
          try {
            localStorage.setItem(key, e.target.value)
            setFailed(false)
          } catch {
            setFailed(true)
          }
        }}
      />
      {failed && <p role="alert">{error}</p>}
    </details>
  )
}
