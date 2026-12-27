import { downloadGuide } from "@/lib/guide-pdf"
import { sermonTitle } from "@/lib/sermon-titles"
import { ConceptMap, Transcript, passageUrl, topicLabel } from "./discover"
import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { FunctionReturnType } from "convex/server"
import { Scripture } from "./scripture"
import { serviceReferences } from "@/lib/scripture"
import { highlights } from "@/lib/study"
import { studyThemes } from "@/lib/companion"
import Link from "next/link"
import { ArchiveExcerpt, Companion } from "./companion"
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
    download: "Download PDF",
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
    download: "Télécharger le PDF",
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
    download: "Descargar PDF",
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
  const detail = useQuery(api.study.detail, {
    id: props.id,
  })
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
  initialLine,
  room,
  lang,
  saved,
  size,
  share,
}: StudyProps & { published?: Published; initialLine?: number }) {
  const title = sermonTitle(room, lang)
  const t = copy[lang]
  const [link, setLink] = useState("")
  const teachings = room.teachings?.map((c) => c[lang] ?? c.en) ?? []
  const [tab, setTab] = useState(0)
  const tabs = {
    en: ["Study guide", "Ask AI", "Connections", "Scripture"],
    fr: ["Guide d’étude", "Demander à l’IA", "Liens", "Écritures"],
    es: ["Guía de estudio", "Preguntar a la IA", "Conexiones", "Escrituras"],
  }[lang]
  const dialog = useRef<HTMLDialogElement>(null)
  const refs = serviceReferences(room)
  const passages = [
    ...new Set([room.scripture?.pin, ...refs].filter(Boolean)),
  ].join(" · ")
  const study = published?.study?.[lang]
  const themes = studyThemes(room.guide ?? [], lang)
  const samples = room.guide ?? []
  const quotes = [
    ...new Set([
      ...teachings,
      ...highlights(
        samples.map((c) => ({ ...c, [lang]: c[lang] || c.en })),
        lang
      ).map((c) => c.text),
    ]),
  ].slice(0, Math.max(3, teachings.length))
  const excerptLabel = {
    en: "From the sermon",
    fr: "Extraits du message",
    es: "Fragmentos del sermón",
  }[lang]
  const focus = themes.join(" · ") || title
  const reference = room.scripture?.pin || refs[0]
  const first = quotes[0]
  const reflection = themes.length
    ? {
        en: `What does this excerpt reveal about ${focus}? Describe one decision it could change this week.`,
        fr: `Que révèle cet extrait sur ce thème « ${focus} » ? Quelle décision pourrait-il changer cette semaine ?`,
        es: `¿Qué revela este fragmento sobre «${focus}»? ¿Qué decisión podría cambiar esta semana?`,
      }[lang]
    : first
      ? t.selected
      : t.intro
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
          items: [first || empty],
        },
        {
          heading: t.begin,
          items: [reflection],
        },
        ...(quotes.length > 1
          ? [{ heading: t.teachings, items: quotes.slice(1) }]
          : []),
        { heading: t.deeper, items: [context] },
        { heading: t.practice, items: [t.action] },
        { heading: t.reflect, items: t.questions },
      ]
  const archiveExcerpts = published?.partner.related
    .filter(
      (item) =>
        !published.links.some(
          (link) => link.date === item.date && link.title === item.title
        )
    )
    .map((item) => <ArchiveExcerpt key={item.date} item={item} lang={lang} />)
  const firstLink = published?.links[0]
  const connection = firstLink && {
    ...firstLink,
    title: sermonTitle(firstLink, lang),
  }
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
    ...(study && quotes.length
      ? [{ heading: excerptLabel, items: quotes }]
      : []),
    ...(passages ? [{ heading: tabs[3], items: [passages] }] : []),
    ...(saved.length
      ? [{ heading: t.saved, items: saved.map((c) => c[lang] ?? c.en) }]
      : []),
  ]
  const [pdfStatus, setPdfStatus] = useState<"ready" | "busy" | "failed">(
    "ready"
  )
  const long =
    sections.flatMap((section) => section.items).join(" ").length > 420
  function comparisonPrompt(item: string) {
    if (!connection) return item
    const start = item.indexOf(connection.title)
    if (start < 0) return item
    return (
      <>
        {item.slice(0, start)}
        <Link
          className="text-link"
          href={passageUrl(
            connection.id,
            lang,
            connection.preview[lang].thenSequence
          )}
        >
          {connection.title} ↗
        </Link>
        {item.slice(start + connection.title.length)}
      </>
    )
  }
  const fullStudy = sections.map((section) => (
    <div key={section.heading}>
      <h3>{section.heading}</h3>
      {section.items.map((item, i) => (
        <p key={i}>
          {section.heading === tabs[2] ? comparisonPrompt(item) : item}
        </p>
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
          (i === 3 && !passages) ? null : (
            <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
              {label}
            </button>
          )
        )}
      </div>
      {published?.writing && !study && (
        <p
          role="status"
          className={published.writing === "pending" ? "connecting" : "muted"}
        >
          {published.writing === "pending"
            ? {
                en: "Writing your study in the background. You can leave and return.",
                fr: "Rédaction du guide en arrière-plan. Vous pouvez revenir plus tard.",
                es: "Preparando la guía en segundo plano. Puedes volver más tarde.",
              }[lang]
            : {
                en: "The English study couldn’t be generated. You can still read the sermon excerpts.",
                fr: "La génération de l’étude en français a échoué. Vous pouvez toujours lire les extraits de la prédication.",
                es: "No se pudo generar el estudio en español. Aún puedes leer los fragmentos del sermón.",
              }[lang]}
        </p>
      )}
      {tab === 0 && published && !published.lineCount && initialLine && (
        <div id="passage" className="transcript">
          <h3>{excerptLabel}</h3>
          {[...samples, ...(room.teachings ?? [])]
            .filter((c) => c.sequence === initialLine)
            .slice(0, 1)
            .map((line) => (
              <p className="focused" key={line.sequence}>
                #{line.sequence} {line[lang] || line.en}
              </p>
            ))}
        </div>
      )}
      {tab === 0 && published && !!published.lineCount && (
        <details className="guide-notes" id="passage" open={!!initialLine}>
          <summary>
            {
              {
                en: published.demo ? "Study text" : "Full transcript",
                fr: published.demo
                  ? "Texte de l’étude"
                  : "Transcription complète",
                es: published.demo
                  ? "Texto del estudio"
                  : "Transcripción completa",
              }[lang]
            }{" "}
            · {published.lineCount}
          </summary>
          <Transcript
            id={published.guideId}
            total={published.lineCount}
            lang={lang}
            initial={initialLine}
          />
        </details>
      )}
      <Companion
        demo={published?.demo}
        links={published?.links}
        key={lang}
        room={room}
        lang={lang}
        tab={tab}
      />
      {tab === 3 && (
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
          {published.links.map((link) => {
            const related = link.preview[lang]
            const [practice, compare, open, missing] = {
              en: [
                "Practice",
                "How does each sermon put this teaching into practice? What changes when you read them together?",
                "Open related guide",
                "Open the guide to explore its study prompts.",
              ],
              fr: [
                "Mise en pratique",
                "Comment chaque message applique-t-il cet enseignement ? Que découvrez-vous en les lisant ensemble ?",
                "Lire le guide associé",
                "Ouvrez le guide pour voir ses questions.",
              ],
              es: [
                "Aplicación",
                "¿Cómo aplica cada sermón esta enseñanza? ¿Qué descubres al leerlos juntos?",
                "Abrir guía relacionada",
                "Abre la guía para ver sus preguntas.",
              ],
            }[lang]
            return (
              <details className="comparison" key={link.id}>
                <summary>
                  {sermonTitle(link, lang)}
                  <small>
                    {[...link.shared, topicLabel(link.theme, lang)]
                      .filter(Boolean)
                      .join(" · ") || link.reason}
                  </small>
                </summary>
                <div className="pair">
                  {[
                    {
                      title: sermonTitle(link, lang),
                      ...related,
                      quote: related.pair?.then,
                    },
                    {
                      title,
                      quote: related.pair?.now,
                      teaching: sections[0].items[0],
                      practice: study?.[3],
                    },
                  ].map((item, i) => (
                    <article key={i}>
                      <h4>
                        {i === 0 ? (
                          <Link
                            href={passageUrl(
                              link.id,
                              lang,
                              link.preview[lang].thenSequence
                            )}
                          >
                            {item.title} ↗
                          </Link>
                        ) : (
                          <button
                            className="text-link"
                            onClick={() => setTab(0)}
                          >
                            {item.title}
                          </button>
                        )}
                      </h4>
                      {item.quote && (
                        <blockquote lang={related.pair?.language}>
                          {item.quote}
                          {i === 1 && related.nowSequence && (
                            <Link
                              href={passageUrl(
                                published.guideId,
                                lang,
                                related.nowSequence
                              )}
                            >
                              #{related.nowSequence} ↗
                            </Link>
                          )}
                        </blockquote>
                      )}
                      {item.teaching !== item.quote && (
                        <p>{item.teaching || (item.quote ? null : missing)}</p>
                      )}
                      {item.practice && (
                        <>
                          <strong>{practice}</strong>
                          <p>{item.practice}</p>
                        </>
                      )}
                    </article>
                  ))}
                </div>
                <p>
                  {related.pair
                    ? {
                        en: "Which words change the emphasis? Choose one action that would put both excerpts into practice.",
                        fr: "Quels mots changent la perspective ? Choisissez une action qui mette les deux extraits en pratique.",
                        es: "¿Qué palabras cambian el enfoque? Elige una acción que ponga ambos fragmentos en práctica.",
                      }[lang]
                    : compare}
                </p>
                <Link
                  href={passageUrl(
                    link.id,
                    lang,
                    link.preview[lang].thenSequence
                  )}
                >
                  {open} ↗
                </Link>
              </details>
            )
          })}
          {archiveExcerpts}
          <ConceptMap
            churchId={published.churchId}
            demo={published.demo}
            title={title}
            topics={published.topics ?? []}
            lang={lang}
          />
          {!published.links.length &&
            !published.partner.related.length &&
            !published.topics?.length && (
              <p>
                {
                  {
                    en: "No related sermons yet.",
                    fr: "Aucun lien pour le moment.",
                    es: "Aún no hay sermones relacionados.",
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
            {!study && first && <p>{reflection}</p>}
            {study && (
              <>
                <h3>{t.practice}</h3>
                <p>{study[3]}</p>
              </>
            )}
            {passages && (
              <button className="reference-link" onClick={() => setTab(3)}>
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
                <h2>{title}</h2>
                {fullStudy}
              </article>
            </dialog>
          </>
        ) : (
          fullStudy
        )}
        {published && published.links.length > 0 && (
          <div className="connections">
            <h3>
              {
                {
                  en: "Related sermons",
                  fr: "Messages associés",
                  es: "Sermones relacionados",
                }[lang]
              }
            </h3>
            {published.links.map((link) => (
              <Link
                key={link.id}
                href={passageUrl(
                  link.id,
                  lang,
                  link.preview[lang].thenSequence
                )}
              >
                <span>{sermonTitle(link, lang)} ↗</span>
              </Link>
            ))}
          </div>
        )}
        {published && (
          <PrivateNotes
            key={published.guideId}
            id={published.guideId}
            lang={lang}
          />
        )}
        {published?.churchId && (
          <Link className="library-link" href={"/church/" + published.churchId}>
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
          <button
            className="primary"
            disabled={pdfStatus === "busy"}
            onClick={async () => {
              setPdfStatus("busy")
              try {
                await downloadGuide({
                  title,
                  label: t.title,
                  church: room.churchName,
                  date: room.serviceDate,
                  lang,
                  sections: downloadable,
                })
                setPdfStatus("ready")
              } catch {
                setPdfStatus("failed")
              }
            }}
          >
            {pdfStatus === "busy"
              ? {
                  en: "Preparing PDF…",
                  fr: "Création du PDF…",
                  es: "Preparando PDF…",
                }[lang]
              : t.download}
          </button>
          {pdfStatus === "failed" && (
            <p role="alert">
              {
                {
                  en: "Couldn’t create the PDF. Try again.",
                  fr: "Impossible de créer le PDF. Réessayez.",
                  es: "No se pudo crear el PDF. Inténtalo de nuevo.",
                }[lang]
              }
            </p>
          )}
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
