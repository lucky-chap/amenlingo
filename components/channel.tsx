import type { Announcement } from "@/lib/reference-packet"
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { Headphones, Pause, Radio } from "lucide-react"
import { openLiveAudio } from "@/lib/live-audio"
import { useAction, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { recoveryPage, type Player } from "@/lib/player"
import type { Caption, Language } from "@/lib/service"
import type { useSpeech } from "@/hooks/use-speech"

const listeningCopy = {
  fr: {
    title: "Mode d’écoute",
    everything: "Tout écouter",
    live: "Suivre le direct",
    allHint:
      "Chaque passage disponible est lu dans l’ordre, même après le culte.",
    liveHint: "Au-delà de 30 s de retard, le lecteur peut sauter des passages.",
    skipped: "Passages sautés pour rattraper le direct",
  },
  es: {
    title: "Modo de escucha",
    everything: "Escuchar todo",
    live: "Seguir en vivo",
    allHint:
      "Escucha cada fragmento disponible en orden, incluso después del servicio.",
    liveHint:
      "Con más de 30 s de retraso, el reproductor puede saltar fragmentos.",
    skipped: "Fragmentos omitidos para alcanzar el directo",
  },
}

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
    limited: "Translation limit reached. Waiting for the next caption.",
    untranslated: "Translation unavailable for this caption.",
    failed: "Could not generate audio. Follow the captions.",
    blocked: "Tap headphones to resume",
    delay: "Delayed",
    missing: "Audio missing. Follow captions.",
    fallback: "Browser voice (fallback)",
    stop: "Stop browser voice",
    source: "Original microphone · Short clips",
    waiting: "Waiting for the host’s microphone",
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
    limited:
      "Le service de traduction a atteint sa limite. Passez en anglais pour suivre en direct.",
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
    limited: "Límite de traducción alcanzado. Esperando el próximo subtítulo.",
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
  frenchInterpreter,
  liveAudio,
  receive,
  player,
  firstTurn,
  captions,
  lang,
  speech,
  ended,
  connected,
}: {
  code: string
  receive: (a: Announcement) => void
  frenchInterpreter?: string
  liveAudio?: string
  player: Player
  firstTurn: number
  captions: Caption[]
  lang: Language
  speech: ReturnType<typeof useSpeech>
  ended: boolean
  connected: boolean
}) {
  const startOnJoin = useRef(!ended)
  const relay = lang === "en" && !ended ? liveAudio : undefined
  const interpreter =
    lang === "fr" && !ended && connected ? frenchInterpreter : undefined
  const join = useAction(api.livekit.join)
  const [failed, setFailed] = useState<string>()
  const retry = useRef({ stream: liveAudio, count: 0 })
  useEffect(() => {
    if (retry.current.stream !== liveAudio)
      retry.current = { stream: liveAudio, count: 0 }
    if (!failed || failed !== liveAudio || !connected || ended) return
    const timer = setTimeout(
      () => {
        retry.current.count++
        setFailed(undefined)
      },
      Math.min(30000, 2000 * 2 ** retry.current.count)
    )
    return () => clearTimeout(timer)
  }, [failed, liveAudio, connected, ended])
  const feed = useQuery(api.audio.channel, relay ? "skip" : { code, lang })
  const {
    recovery,
    interpreting,
    mode,
    delay,
    gap,
    turn,
    listening,
    speed,
    skipped,
  } = useSyncExternalStore(player.subscribe, player.snapshot, player.snapshot)
  const after = interpreting
    ? undefined
    : recoveryPage(lang, feed, recovery, firstTurn)
  const page = useQuery(
    api.audio.channel,
    after === undefined ? "skip" : { code, lang, after }
  )
  const clips = after === undefined ? feed : page
  useLayoutEffect(
    () =>
      player.update(
        lang,
        firstTurn ? clips?.filter((c) => c.sequence >= firstTurn) : clips,
        firstTurn,
        relay,
        feed
      ),
    [lang, clips, player, firstTurn, relay, feed]
  )
  useEffect(() => {
    if (startOnJoin.current) player.play()
    return player.close
  }, [player])
  const labels = copy[lang]
  const options =
    lang !== "en" && !interpreting && !speech.listening
      ? listeningCopy[lang]
      : undefined
  const playing = mode === "playing" || mode === "buffering"
  useEffect(() => {
    if (!liveAudio || ended || liveAudio === failed) return
    return openLiveAudio({
      identity: interpreter,
      audio: !!(relay || interpreter) && playing,
      receive,
      ticket: () => join({ code, streamId: liveAudio }),
      listen: (track) => {
        if (track) retry.current.count = 0
        if (interpreter) player.interpret(track)
        else player.attachLive(track)
      },
      failed: () => setFailed(liveAudio),
    })
  }, [
    interpreter,
    relay,
    playing,
    failed,
    code,
    join,
    player,
    liveAudio,
    ended,
    receive,
  ])
  const last = clips?.find((c) => c.sequence === turn) ?? clips?.at(-1)
  const latest = last && last.sequence >= firstTurn ? last : undefined
  const translated = captions.find((c) => c.sequence === latest?.sequence)?.[
    lang
  ]
  const unavailable =
    latest?.status === "unavailable" || latest?.status === "failed"
  const preparing = clips?.some(
    (c) => c.status === "queued" || c.status === "generating"
  )
  const loading =
    !connected ||
    (mode === "buffering" && !ended && (!relay || failed !== relay))
  const status = !connected
    ? {
        en: "Reconnecting to the room…",
        fr: "Reconnexion au service…",
        es: "Reconectando al servicio…",
      }[lang]
    : mode === "buffering" && ended && lang === "en" && !preparing
      ? labels.ended
      : mode === "buffering" && relay
        ? failed === relay
          ? "Disconnected"
          : "Connecting to LiveKit…"
        : mode === "playing" && delay > 6
          ? labels.delay
          : mode === "buffering" && preparing
            ? labels.preparing
            : labels[mode]
  return (
    <div className="channel">
      {lang === "en" && !speech.listening && !ended && (
        <div className="audio-source" role="status">
          <Radio size={17} aria-hidden />
          <strong>
            {relay
              ? "Original microphone · LiveKit"
              : latest
                ? labels.source
                : labels.waiting}
          </strong>
        </div>
      )}
      {options && (
        <div className="listening">
          <div
            className="listening-options"
            role="group"
            aria-label={options.title}
          >
            {(["everything", "live"] as const).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={listening === value}
                aria-describedby={
                  value === "live" ? "live-mode-hint" : undefined
                }
                onClick={() => player.setListening(value)}
              >
                {options[value]}
              </button>
            ))}
          </div>
          <small className="muted">
            {listening === "everything" && <>{options.allHint} </>}
            <span id="live-mode-hint">
              {options.live} · {options.liveHint}
            </span>
          </small>
          {skipped > 0 && (
            <p role="status">
              {options.skipped} · {skipped}
            </p>
          )}
        </div>
      )}
      <div className="actions">
        <button
          className={playing ? "primary" : "outline"}
          onClick={() => {
            setFailed(undefined)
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
            <button
              className="outline"
              onClick={() => {
                setFailed(undefined)
                player.live(feed)
              }}
            >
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
        <p className={loading ? "muted connecting" : "muted"} role="status">
          {status}
          {options && speed > 1 && ` · ${speed.toFixed(2).replace(".", ",")}×`}
          {connected && mode !== "off" && delay > 0 && ` · ~${delay} s`}
          {connected && lang !== "en" && (
            <>
              {" · "}
              {interpreting
                ? "Interprète en direct"
                : !latest && !ended
                  ? labels.waiting
                  : labels.source}
            </>
          )}
        </p>
      )}
      {playing && !ended && (
        <small className="muted">
          {
            {
              en: "Near the microphone? Use headphones to avoid feedback.",
              fr: "Près du micro ? Utilisez des écouteurs pour éviter le larsen.",
              es: "¿Cerca del micrófono? Usa auriculares para evitar el acople.",
            }[lang]
          }
        </small>
      )}
      {relay && failed === relay && (
        <p role="alert">
          Live audio disconnected.{" "}
          <button className="text-link" onClick={() => setFailed(undefined)}>
            Retry
          </button>
        </p>
      )}
      {!interpreting && (gap || unavailable) && (
        <p role="alert">
          {latest?.status === "failed"
            ? lang !== "en" && !translated
              ? latest.translationFailure === "limit"
                ? labels.limited
                : labels.untranslated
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
