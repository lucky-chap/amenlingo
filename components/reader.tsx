"use client"
import type { Announcement } from "@/lib/reference-packet"

import { useMutation } from "convex/react"
import { api } from "@/convex/_generated/api"
import { Study, SaveCaption } from "./study"
import { useEffect, useState, useSyncExternalStore } from "react"
import { Minus, Plus } from "lucide-react"
import { recentKey, recentRooms } from "@/lib/companion"
import { Player } from "@/lib/player"
import { Channel } from "./channel"
import { serviceReferences } from "@/lib/scripture"
import { Scripture } from "./scripture"
import { useSpeech } from "@/hooks/use-speech"
import {
  languages,
  readerCaptions,
  type Language,
  type Room,
} from "@/lib/service"

const copy = {
  en: {
    newest: "Latest caption",
    live: "Live",
    disconnected: "Disconnected",
    ended: "Service ended",
    sample: "Sample",
    earlier: "Earlier captions",
    waiting: "Waiting for the first caption…",
    empty: "No captions were shared.",
    failed: "No English voice available. Check your device’s speech settings.",
    smaller: "Smaller text",
    larger: "Larger text",
  },
  fr: {
    newest: "Dernier sous-titre",
    live: "En direct",
    disconnected: "Déconnecté",
    ended: "Culte terminé",
    sample: "Exemple",
    earlier: "Sous-titres précédents",
    waiting: "En attente du premier sous-titre…",
    empty: "Aucun sous-titre partagé.",
    failed:
      "Voix française indisponible. Vérifiez les paramètres vocaux de votre appareil.",
    smaller: "Réduire le texte",
    larger: "Agrandir le texte",
  },
  es: {
    newest: "Último subtítulo",
    live: "En vivo",
    disconnected: "Sin conexión",
    ended: "Servicio finalizado",
    sample: "Ejemplo",
    earlier: "Subtítulos anteriores",
    waiting: "Esperando el primer subtítulo…",
    empty: "No se compartieron subtítulos.",
    failed:
      "No hay voz en español disponible. Revisa los ajustes de voz de tu dispositivo.",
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
  const [packet, receive] = useState<Announcement>()
  const [lang, setLang] = useState<Language>("en")
  const [tab] = useState(() => crypto.randomUUID())
  const date = room.serviceDate
  const connectedGuide = !!room.partner
  useEffect(() => {
    if (!date) return
    try {
      const previous = recentRooms(sessionStorage.getItem(recentKey))
      sessionStorage.setItem(
        recentKey,
        JSON.stringify(
          [
            { code, title: room.title, date, connected: connectedGuide },
            ...previous.filter((r) => r.code !== code),
          ].slice(0, 20)
        )
      )
    } catch {
      // Storage can be disabled. The room still works via its link.
    }
  }, [code, date, room.title, connectedGuide])
  const beat = useMutation(api.rooms.heartbeat)
  useEffect(() => {
    if (!room.attendance || room.ended || !connected) return
    const ping = () => void beat({ code, tab, lang }).catch(() => {})
    ping()
    const timer = setInterval(ping, 25000)
    return () => clearInterval(timer)
  }, [beat, code, tab, lang, connected, room.ended, room.attendance])
  const [player] = useState(() => new Player())
  const [firstTurn, setFirstTurn] = useState(0)
  const { turn } = useSyncExternalStore(
    player.subscribe,
    player.snapshot,
    player.snapshot
  )
  const speech = useSpeech(room.captions, lang)
  return (
    <ReaderView
      room={room}
      live
      packet={
        room.liveAudio &&
        packet &&
        packet.revision > (room.referenceRevision ?? 0)
          ? packet
          : undefined
      }
      lang={lang}
      connected={connected}
      firstTurn={firstTurn}
      playingTurn={turn}
      changeLanguage={(key) => {
        if (player.snapshot().mode === "blocked") player.play()
        if (key === lang) return
        setFirstTurn(
          key === "en" ? 0 : (turn ?? room.captions.at(-1)?.sequence ?? 0)
        )
        setLang(key)
        if (speech.listening) speech.start(key)
        else speech.stop()
      }}
      audio={<span className="muted">{languages[lang]}</span>}
      channel={
        <>
          <Channel
            code={code}
            player={player}
            frenchInterpreter={room.frenchInterpreter}
            liveAudio={room.liveAudio}
            receive={receive}
            firstTurn={firstTurn}
            captions={room.captions}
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
  firstTurn = 0,
  playingTurn,
  audio,
  channel,
  controls,
  live = false,
  packet,
}: {
  room: Room
  lang: Language
  changeLanguage: (lang: Language) => void
  connected?: boolean
  firstTurn?: number
  playingTurn?: number
  audio: React.ReactNode
  channel?: React.ReactNode
  live?: boolean
  packet?: Announcement
  controls?: React.ReactNode
}) {
  const [saved, save] = useState<Room["captions"]>([])
  const [size, setSize] = useState(1)
  const { title, ended } = room
  const captions = readerCaptions(room.captions, lang)
  const latest = captions.at(-1)
  const spoken = playingTurn
    ? captions.find((c) => c.sequence === playingTurn)
    : undefined
  const selected = spoken ?? latest
  const current =
    selected && selected.sequence >= firstTurn ? selected : undefined
  const ahead =
    current && latest && latest.sequence > current.sequence ? latest : undefined
  const history = current
    ? captions.filter((c) => c.sequence < current.sequence)
    : captions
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
              if (key === lang && controls) return
              changeLanguage(key)
            }}
          >
            {languages[key]}
          </button>
        ))}
      </div>
      {ended && live && !room.guide && (
        <p className="study card">
          {
            {
              en: "No study guide was enabled for this service. Choose a connected guide when hosting to see earlier sermons and Ask AI after the service.",
              fr: "Aucun guide pour ce culte. Choisissez un guide connecté à la création pour consulter les sermons précédents et interroger l’IA.",
              es: "No se activó una guía para este servicio. Elige una guía conectada al crear el servicio para ver sermones anteriores y consultar la IA.",
            }[lang]
          }
        </p>
      )}
      {ended && room.guide && (
        <Study room={room} lang={lang} saved={saved} size={size} share={live} />
      )}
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
        {ahead && (
          <div className="newest-caption" aria-live="polite">
            <strong>{labels.newest}</strong>
            <p>{ahead.text}</p>
          </div>
        )}
        <div
          className="current"
          aria-live="polite"
          aria-atomic="true"
          data-size={size}
        >
          {current ? (
            <p>{current.text}</p>
          ) : (
            <p className="muted">{ended ? labels.empty : labels.waiting}</p>
          )}
        </div>
        {room.guide && !ended && current && (
          <SaveCaption
            saved={saved}
            save={save}
            lang={lang}
            line={room.captions.find((c) => c.sequence === current.sequence)!}
          />
        )}
        {controls}
      </div>
      {(room.captions.length > 0 ||
        room.scripture?.pin ||
        !!room.earlierReferences?.length ||
        packet) && (
        <Scripture
          settings={room.scripture}
          captions={room.captions}
          earlier={
            live
              ? [
                  ...serviceReferences(room, playingTurn),
                  ...(packet && (!playingTurn || packet.turn <= playingTurn)
                    ? packet.references
                    : []),
                ]
              : undefined
          }
          through={playingTurn ?? room.captions.at(-1)?.sequence ?? 0}
          lang={lang}
          size={size}
        />
      )}
      {history.length > 0 && (
        <div className="history">
          <h2>{labels.earlier}</h2>
          {history
            .slice()
            .reverse()
            .map((c) => (
              <p key={c.sequence} style={{ fontSize: 16 + size * 3 }}>
                {c.text}
              </p>
            ))}
        </div>
      )}
    </section>
  )
}
