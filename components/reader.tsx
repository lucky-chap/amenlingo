"use client"

import { useState } from "react"
import { Minus, Plus } from "lucide-react"
import { Channel } from "./channel"
import { useSpeech } from "@/hooks/use-speech"
import { languages, type Language, type Room } from "@/lib/service"

const copy = {
  en: {
    live: "Live",
    disconnected: "Disconnected",
    ended: "Service ended",
    sample: "Sample",
    earlier: "Earlier captions",
    waiting: "Waiting for the first caption…",
    empty: "No captions were shared.",
    failed: "No English voice available. Check your device’s speech settings.",
    missing: "English only",
    smaller: "Smaller text",
    larger: "Larger text",
  },
  fr: {
    live: "En direct",
    disconnected: "Déconnecté",
    ended: "Culte terminé",
    sample: "Exemple",
    earlier: "Sous-titres précédents",
    waiting: "En attente du premier sous-titre…",
    empty: "Aucun sous-titre partagé.",
    failed:
      "Voix française indisponible. Vérifiez les paramètres vocaux de votre appareil.",
    missing: "En anglais uniquement",
    smaller: "Réduire le texte",
    larger: "Agrandir le texte",
  },
  es: {
    live: "En vivo",
    disconnected: "Sin conexión",
    ended: "Servicio finalizado",
    sample: "Ejemplo",
    earlier: "Subtítulos anteriores",
    waiting: "Esperando el primer subtítulo…",
    empty: "No se compartieron subtítulos.",
    failed:
      "No hay voz en español disponible. Revisa los ajustes de voz de tu dispositivo.",
    missing: "Solo en inglés",
    smaller: "Reducir el texto",
    larger: "Ampliar el texto",
  },
}

export function Reader({
  room,
  code,
  connected,
}: {
  room: Room
  code: string
  connected: boolean
}) {
  const [lang, setLang] = useState<Language>("en")
  const speech = useSpeech(room.captions, lang)
  return (
    <ReaderView
      room={room}
      lang={lang}
      connected={connected}
      changeLanguage={(key) => {
        setLang(key)
        if (speech.listening) speech.start(key)
        else speech.stop()
      }}
      audio={<span className="muted">{languages[lang]}</span>}
      channel={
        <>
          <Channel
            code={code}
            lang={lang}
            speech={speech}
            ended={room.ended}
            connected={connected}
          />
          {speech.failed && <p role="alert">{copy[lang].failed}</p>}
        </>
      }
    />
  )
}

export function ReaderView({
  room,
  lang,
  changeLanguage,
  connected = true,
  audio,
  channel,
  controls,
}: {
  room: Room
  lang: Language
  changeLanguage: (lang: Language) => void
  connected?: boolean
  audio: React.ReactNode
  channel?: React.ReactNode
  controls?: React.ReactNode
}) {
  const [size, setSize] = useState(1)
  const { title, captions, ended } = room
  const current = captions.at(-1)
  const labels = copy[lang]

  return (
    <section className="reader" lang={lang}>
      <div className="title">
        <p
          className={controls || ended || !connected ? "status idle" : "status"}
        >
          {controls
            ? labels.sample
            : ended
              ? labels.ended
              : !connected
                ? labels.disconnected
                : labels.live}
        </p>
        <h1 lang="en">{title}</h1>
      </div>
      <div className="languages">
        {(Object.keys(languages) as Language[]).map((key) => (
          <button
            key={key}
            lang={key}
            aria-pressed={key === lang}
            onClick={() => {
              if (key === lang) return
              changeLanguage(key)
            }}
          >
            {languages[key]}
          </button>
        ))}
      </div>
      <div className="card reading">
        <div className="row">
          {audio}
          <div className="size">
            <button
              aria-label={labels.smaller}
              disabled={size === 0}
              onClick={() => setSize(size - 1)}
            >
              <Minus size={16} />
            </button>
            <span aria-hidden="true">Aa</span>
            <button
              aria-label={labels.larger}
              disabled={size === 3}
              onClick={() => setSize(size + 1)}
            >
              <Plus size={16} />
            </button>
          </div>
        </div>
        {channel}
        <div
          className="current"
          aria-live="polite"
          aria-atomic="true"
          data-size={size}
        >
          {current ? (
            <>
              {!current[lang] && (
                <span className="muted">{labels.missing}</span>
              )}
              <p lang={current[lang] ? lang : "en"}>
                {current[lang] ?? current.en}
              </p>
            </>
          ) : (
            <p className="muted">{ended ? labels.empty : labels.waiting}</p>
          )}
        </div>
        {controls}
      </div>
      {captions.length > 1 && (
        <div className="history">
          <h2>{labels.earlier}</h2>
          {captions
            .slice(0, -1)
            .reverse()
            .map((c) => (
              <p key={c.sequence} style={{ fontSize: 16 + size * 3 }}>
                {!c[lang] && <small>{labels.missing} · </small>}
                <span lang={c[lang] ? lang : "en"}>{c[lang] ?? c.en}</span>
              </p>
            ))}
        </div>
      )}
    </section>
  )
}
