import type { Language } from "@/lib/service"

const messages = {
  en: {
    library: "Loading sermons…",
    guide: "Loading study guide…",
    more: "Loading more sermons…",
    passage: "Loading passage…",
  },
  fr: {
    library: "Chargement des messages…",
    guide: "Chargement du guide d’étude…",
    more: "Chargement des messages suivants…",
    passage: "Chargement du passage…",
  },
  es: {
    library: "Cargando sermones…",
    guide: "Cargando guía de estudio…",
    more: "Cargando más sermones…",
    passage: "Cargando pasaje…",
  },
}

export function StudyLoading({
  lang,
  view,
}: {
  lang: Language
  view: keyof typeof messages.en
}) {
  return (
    <div role="status" lang={lang} className="study-loading">
      <span className="connecting">{messages[lang][view]}</span>
      {view === "library" && (
        <div className="guide-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div className="loading-card" key={i}>
              <div className="loading-cover" />
              <div className="loading-line short" />
              <div className="loading-line" />
            </div>
          ))}
        </div>
      )}
      {view === "guide" && (
        <div className="loading-guide" aria-hidden="true">
          <div className="loading-line short" />
          <div className="loading-line heading" />
          <div className="loading-card">
            <div className="loading-line short" />
            <div className="loading-line" />
            <div className="loading-line" />
            <div className="loading-line short" />
          </div>
        </div>
      )}
    </div>
  )
}
