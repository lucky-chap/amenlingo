"use client"

import { useRef, useState } from "react"
import { AudioLines, Pause, Play } from "lucide-react"
import { storm } from "@/lib/sermons"
import { languages, type Language } from "@/lib/service"
import styles from "./sermon-preview.module.css"

const clip = storm.captions[15]
const labels = {
  en: [
    "Sermon preview",
    "Mark",
    "Play preview",
    "Pause preview",
    "Audio unavailable. Press play to retry.",
  ],
  fr: [
    "Extrait du sermon",
    "Marc",
    "Écouter l’extrait",
    "Mettre en pause",
    "Audio indisponible. Relancez la lecture.",
  ],
  es: [
    "Vista previa",
    "Marcos",
    "Reproducir fragmento",
    "Pausar fragmento",
    "Audio no disponible. Vuelve a pulsar reproducir.",
  ],
}
// Normalized peaks in 52 equal intervals of each bundled recording.
const peaks = {
  en: "0082896445668846552557743544467655224315533000000000",
  fr: "0582775753333985677125433433378682365346245310000000",
  es: "1898888879778566768861188788587988688888656453111000",
}
const source = (lang: Language) =>
  `/demo-audio/storm-${lang}-${clip.sequence}.mp3`

export function SermonPreview() {
  const [lang, setLang] = useState<Language>("en")
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [failed, setFailed] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)

  const [heading, book, play, pause, errorMessage] = labels[lang]

  function toggle(next = lang) {
    const player = audio.current
    if (!player) return
    const resume = !player.paused
    if (next !== lang) {
      setLang(next)
      setProgress(0)
      setFailed(false)
      if (!resume) return
    } else if (resume) {
      player.pause()
      return
    }
    if (player.getAttribute("src") !== source(next)) player.src = source(next)
    else if (player.error) player.load()
    setFailed(false)
    void player.play().catch((error) => {
      if (error.name !== "AbortError") setFailed(true)
    })
  }

  return (
    <section className={styles.preview} aria-label={heading} lang={lang}>
      <div className={styles.heading}>
        <AudioLines size={18} aria-hidden /> {heading}
        <span>{book} 4:35–41</span>
      </div>
      <blockquote lang={lang} aria-live="polite">
        “{clip[lang]}”
      </blockquote>
      <audio
        ref={audio}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setProgress(0)
        }}
        onTimeUpdate={({ currentTarget: p }) =>
          setProgress(p.duration && !p.ended ? p.currentTime / p.duration : 0)
        }
      />
      <div className={styles.controls}>
        <button
          className={styles.play}
          onClick={() => toggle()}
          aria-label={playing ? pause : play}
        >
          {playing ? (
            <Pause size={18} fill="currentColor" />
          ) : (
            <Play size={18} fill="currentColor" />
          )}
        </button>
        <div className={styles.wave} aria-hidden>
          {peaks[lang].split("").map((peak, i) => (
            <span
              key={i}
              style={{
                height: 4 + Number(peak) * 3,
                opacity: i / peaks[lang].length < progress ? 1 : 0.53,
              }}
            />
          ))}
        </div>
      </div>
      <div
        className={styles.options}
        role="group"
        aria-label={
          {
            en: "Preview language",
            fr: "Langue de l’extrait",
            es: "Idioma del fragmento",
          }[lang]
        }
      >
        {(Object.keys(languages) as Language[]).map((key) => (
          <button
            key={key}
            lang={key}
            aria-pressed={key === lang}
            onClick={() => {
              if (lang !== key) toggle(key)
            }}
          >
            {languages[key]}
          </button>
        ))}
      </div>
      {failed && <small role="alert">{errorMessage}</small>}
    </section>
  )
}
