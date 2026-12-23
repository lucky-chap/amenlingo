import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react"
import { Headphones, Pause, Radio } from "lucide-react"
import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { Player } from "@/lib/player"
import type { Caption, Language } from "@/lib/service"
import type { useSpeech } from "@/hooks/use-speech"

const copy = {
  en: {
    off: "Captions only",
    play: "Headphones",
    pause: "Pause",
    paused: "Paused",
    live: "Back to live",
    playing: "Live",
    buffering: "Buffering",
    preparing: "Preparing spoken translation…",
    untranslated: "Translation unavailable for this caption.",
    failed: "Could not generate audio. Follow the captions.",
    blocked: "Tap headphones to resume",
    delay: "Delayed",
    missing: "Audio missing. Follow captions.",
    fallback: "Browser voice (fallback)",
    stop: "Stop browser voice",
    source: "Original microphone",
    waiting: "Waiting for microphone audio",
    ended: "Service ended",
  },
  fr: {
    off: "Sous-titres seuls",
    play: "Écouteurs",
    pause: "Pause",
    paused: "En pause",
    live: "Retour au direct",
    playing: "En direct",
    buffering: "Chargement",
    preparing: "Préparation de la traduction audio…",
    untranslated: "Traduction indisponible pour ce passage.",
    failed: "Échec de la génération audio. Suivez les sous-titres.",
    blocked: "Appuyez sur Écouteurs pour reprendre",
    delay: "En retard",
    missing: "Audio manquant. Suivez les sous-titres.",
    fallback: "Voix du navigateur (secours)",
    stop: "Arrêter la voix du navigateur",
    source: "Traduction vocale IA",
    waiting: "En attente de la traduction audio",
    ended: "Culte terminé",
  },
  es: {
    off: "Solo subtítulos",
    play: "Auriculares",
    pause: "Pausa",
    paused: "En pausa",
    live: "Volver al directo",
    playing: "En vivo",
    buffering: "Cargando",
    preparing: "Preparando la traducción de voz…",
    untranslated: "Traducción no disponible para este pasaje.",
    failed: "No se pudo generar el audio. Sigue los subtítulos.",
    blocked: "Pulsa Auriculares para continuar",
    delay: "Con retraso",
    missing: "Falta audio. Sigue los subtítulos.",
    fallback: "Voz del navegador (alternativa)",
    stop: "Detener voz del navegador",
    source: "Traducción de voz por IA",
    waiting: "Esperando la traducción de audio",
    ended: "Servicio finalizado",
  },
}

export function Channel({
  code,
  player,
  firstTurn,
  captions,
  lang,
  speech,
  ended,
  connected,
}: {
  code: string
  player: Player
  firstTurn: number
  captions: Caption[]
  lang: Language
  speech: ReturnType<typeof useSpeech>
  ended: boolean
  connected: boolean
}) {
  const startOnJoin = useRef(!ended)
  const clips = useQuery(api.audio.channel, { code, lang })
  const { mode, delay, gap } = useSyncExternalStore(
    player.subscribe,
    player.snapshot,
    player.snapshot
  )
  useLayoutEffect(
    () =>
      player.update(
        lang,
        firstTurn ? clips?.filter((c) => c.sequence >= firstTurn) : clips,
        firstTurn
      ),
    [lang, clips, player, firstTurn]
  )
  useEffect(() => {
    if (startOnJoin.current) player.play()
    return player.close
  }, [player])
  const labels = copy[lang]
  const playing = mode === "playing" || mode === "buffering"
  const last = clips?.at(-1)
  const latest = last && last.sequence >= firstTurn ? last : undefined
  const translated = captions.find((c) => c.sequence === latest?.sequence)?.[
    lang
  ]
  const unavailable =
    latest?.status === "unavailable" || latest?.status === "failed"
  const preparing = clips?.some(
    (c) => c.status === "queued" || c.status === "generating"
  )
  const status =
    mode === "buffering" && ended
      ? labels.ended
      : mode === "playing" && delay > 6
        ? labels.delay
        : mode === "buffering" && preparing
          ? labels.preparing
          : labels[mode]
  return (
    <div className="channel">
      <div className="actions">
        <button
          className={playing ? "primary" : "outline"}
          onClick={() => {
            speech.stop()
            if (playing) player.pause()
            else player.play()
          }}
        >
          {playing ? <Pause size={17} /> : <Headphones size={17} />}
          {playing ? labels.pause : labels.play}
        </button>
        {mode !== "off" && (
          <>
            <button className="outline" onClick={player.live}>
              <Radio size={16} />
              {labels.live}
            </button>
            <button className="text-link" onClick={player.close}>
              {labels.off}
            </button>
          </>
        )}
      </div>
      {!speech.listening && (
        <p className="muted" role="status">
          {connected && (
            <>
              {status}
              {mode !== "off" && delay > 0 && ` · ~${delay} s`} ·{" "}
            </>
          )}
          {!latest && !ended ? labels.waiting : labels.source}
        </p>
      )}
      {(gap || unavailable) && (
        <p role="alert">
          {latest?.status === "failed"
            ? lang !== "en" && !translated
              ? labels.untranslated
              : labels.failed
            : labels.missing}
        </p>
      )}
      <button
        className="text-link"
        aria-pressed={speech.listening}
        onClick={() => {
          player.close()
          if (speech.listening) speech.stop()
          else speech.start(lang)
        }}
      >
        {speech.listening ? labels.stop : labels.fallback}
      </button>
    </div>
  )
}
