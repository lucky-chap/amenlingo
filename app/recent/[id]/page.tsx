"use client"
import { use, useState } from "react"
import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { GuideView } from "@/components/study"
import { Notice } from "@/components/header"
import { languages, type Language } from "@/lib/service"

export default function PublicGuide({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = use(params)
  const guide = useQuery(api.study.detail, { id })
  const [lang, setLang] = useState<Language>("en")
  if (guide === undefined)
    return (
      <p className="center" role="status">
        Opening guide…
      </p>
    )
  if (!guide) return <Notice>Guide unavailable.</Notice>
  return (
    <section className="reader public-reader" lang={lang}>
      <div className="title">
        <p className="eyebrow">
          {new Date(guide.serviceDate).toLocaleDateString(lang, {
            dateStyle: "long",
          })}
        </p>
        <h1>{guide.title}</h1>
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
        key={id}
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
