"use client"
import { sermonTitle } from "@/lib/sermon-titles"
import { StudyLoading } from "@/components/study-loading"
import { use, useState } from "react"
import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { GuideView } from "@/components/study"
import { Notice } from "@/components/header"
import { languages, type Language } from "@/lib/service"

export default function PublicGuide({
  params,
  searchParams,
}: {
  searchParams: Promise<{ line?: string; lang?: string }>
  params: Promise<{ id: string }>
}) {
  const { id } = use(params)
  const options = use(searchParams)
  const guide = useQuery(api.study.detail, { id })
  const [lang, setLang] = useState<Language>(
    options.lang === "es" || options.lang === "en" ? options.lang : "fr"
  )
  if (guide === undefined) return <StudyLoading lang={lang} view="guide" />
  if (!guide) return <Notice>Guide unavailable.</Notice>
  return (
    <section className="reader public-reader" lang={lang}>
      <div className="title">
        <p className="eyebrow">
          {guide.demo
            ? "Obed · " +
              new Date(guide.serviceDate).toLocaleDateString(lang, {
                dateStyle: "long",
                timeZone: "UTC",
              })
            : new Date(guide.serviceDate).toLocaleDateString(lang, {
                dateStyle: "long",
              })}
        </p>
        {guide.churchName && (
          <p className="church-name">
            <bdi>{guide.churchName}</bdi>
          </p>
        )}
        <h1>{sermonTitle(guide, lang)}</h1>
      </div>
      <div className="languages">
        {(Object.keys(languages) as Language[]).map((key) => (
          <button
            key={key}
            aria-pressed={lang === key}
            onClick={() => setLang(key)}
          >
            {languages[key]}
          </button>
        ))}
      </div>
      <GuideView
        key={id + ":" + options.line}
        initialLine={Number(options.line) || undefined}
        published={guide}
        room={guide}
        lang={lang}
        size={0}
        saved={[]}
        share
      />
    </section>
  )
}
