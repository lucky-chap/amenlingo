"use client"

import { sermonTitle } from "@/lib/sermon-titles"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import {
  Headphones,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  VolumeX,
} from "lucide-react"
import { Header } from "@/components/header"
import { ReaderView } from "@/components/reader"
import { demoNarration, type VoiceIssue } from "@/lib/narration"
import { neighbor, storm } from "@/lib/sermons"
import type { Language } from "@/lib/service"

const audioLabels = {
  en: {
    listen: "Listen",
    mute: "Mute",
    blocked: "Tap Listen to start the audio.",
    unavailable: "Voice unavailable. Check your browser’s speech settings.",
    silent: "Read without audio",
  },
  fr: {
    listen: "Écouter",
    mute: "Couper le son",
    blocked: "Appuyez sur Écouter pour démarrer l’audio.",
    unavailable:
      "Voix indisponible. Vérifiez les paramètres vocaux de votre navigateur.",
    silent: "Lire sans audio",
  },
  es: {
    listen: "Escuchar",
    mute: "Silenciar",
    blocked: "Pulsa Escuchar para iniciar el audio.",
    unavailable: "Voz no disponible. Revisa los ajustes de voz del navegador.",
    silent: "Leer sin audio",
  },
}

export default function Demo() {
  const [sermon, setSermon] = useState(storm)
  const [lang, setLang] = useState<Language>("fr")
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [muted, setMuted] = useState(false)
  const [issue, setIssue] = useState<VoiceIssue | null>(null)
  const media = useRef<HTMLAudioElement>(null)
  const narration = useRef<ReturnType<typeof demoNarration> | null>(null)
  const { title, captions } = sermon
  const other = sermon === storm ? neighbor : storm
  const current = captions[index]
  const finished = !current
  const listening = !muted && !issue
  const labels = audioLabels[lang]

  useLayoutEffect(() => {
    if (!current || muted || !media.current) return
    const line = demoNarration(
      media.current,
      `/demo-audio/${sermon === storm ? "storm" : "neighbor"}-${lang}-${current.sequence}.mp3`,
      current[lang],
      lang,
      () => setIndex(index + 1),
      setIssue
    )
    narration.current = line
    return () => {
      line.cancel()
      narration.current = null
    }
  }, [current, index, lang, muted, sermon])

  useEffect(() => {
    if (!current || issue) return
    if (paused) {
      narration.current?.pause()
      return
    }
    if (!muted) {
      // Strict Mode mounts and disposes a trial effect. Only start the
      // audio that still belongs to the rendered caption.
      const line = narration.current
      queueMicrotask(() => {
        if (line === narration.current) line?.play()
      })
      return
    }
    // A reading timer is only needed when the listener explicitly mutes.
    const words = current[lang].split(/\s+/).length
    const timer = window.setTimeout(
      () => setIndex(index + 1),
      Math.max(3800, words * 400)
    )
    return () => clearTimeout(timer)
  }, [current, index, lang, paused, muted, issue])

  function restart(next = sermon) {
    setSermon(next)
    setIndex(0)
    setPaused(false)
    setIssue(null)
  }

  return (
    <>
      <Header />
      <main className="room">
        <audio ref={media} preload="none" />
        <ReaderView
          key={title}
          room={{
            title,
            captions: captions.slice(0, index + 1),
            ended: finished,
            guide: finished ? captions : [],
          }}
          lang={lang}
          changeLanguage={(key) => {
            setLang(key)
            setIssue(null)
          }}
          audio={
            <button
              aria-pressed={listening}
              className={listening ? "primary" : "outline"}
              onClick={() => {
                if (issue) {
                  // Start directly inside the click when autoplay was blocked.
                  setIssue(null)
                  setPaused(false)
                  narration.current?.play()
                } else {
                  setMuted(!muted)
                  if (muted) setPaused(false)
                }
              }}
            >
              {listening ? <VolumeX size={19} /> : <Headphones size={19} />}
              {listening ? labels.mute : labels.listen}
            </button>
          }
          channel={
            issue && (
              <div className="hint" role="status">
                <p>{labels[issue]}</p>
                <button
                  className="text-link"
                  onClick={() => {
                    setMuted(true)
                    setIssue(null)
                    setPaused(false)
                  }}
                >
                  {labels.silent}
                </button>
              </div>
            )
          }
          controls={
            <div lang="en">
              <div className="demo-controls">
                <button
                  disabled={!!issue}
                  onClick={() => {
                    if (finished) restart()
                    else setPaused(!paused)
                  }}
                >
                  {finished ? (
                    <RotateCcw size={17} />
                  ) : paused ? (
                    <Play size={17} />
                  ) : (
                    <Pause size={17} />
                  )}
                  {finished ? "Restart" : paused ? "Resume" : "Pause"}
                </button>
                <span>
                  {Math.min(index + 1, captions.length)} / {captions.length}
                </span>
                <button
                  disabled={finished}
                  onClick={() => {
                    setIssue(null)
                    setIndex(index + 1)
                  }}
                >
                  {index === captions.length - 1 ? "Study guide" : "Next"}{" "}
                  <SkipForward size={17} />
                </button>
              </div>
              <div className="demo-options">
                <span className="muted">
                  AI narration · Browser voice fallback
                </span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => restart(other)}
                >
                  <span lang={lang}>
                    {{ en: "Try", fr: "Essayer", es: "Probar" }[lang]} “
                    {sermonTitle(other, lang)}”
                  </span>
                </button>
              </div>
            </div>
          }
        />
      </main>
    </>
  )
}
