import type { Announcement } from "@/lib/reference-packet"
import { useEffect, useRef, useState } from "react"
import { useAction, useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { openLiveAudio } from "@/lib/live-audio"
import {
  microphone,
  type FinalTurn,
  type TranscriptionStatus,
  type MicStats,
  type MicAudio,
} from "@/lib/live-mic"

export function useMicrophone(code: string, hostKey: string) {
  const sent = useRef(0)
  const sender = useRef<((a: Announcement) => void) | null>(null)
  const room = useQuery(api.rooms.watch, { code })
  const revision = room?.referenceRevision
  const references = room?.earlierReferences
  const turns = room?.referenceTurns
  const turn = room?.referenceTurns?.at(-1) ?? 0
  useEffect(() => {
    if (
      !revision ||
      !references?.length ||
      !sender.current ||
      sent.current >= revision
    )
      return
    sent.current = revision
    const batch = turn
      ? references.filter((_, i) => turns?.[i] === turn)
      : references.slice(-1)
    sender.current({ revision, references: batch, turn })
  }, [revision, references, turns, turn])
  const token = useAction(api.speech.token)
  const join = useAction(api.livekit.join)
  const setLive = useMutation(api.audio.setLive)
  const original = useMutation(api.audio.original)
  const active = useRef<ReturnType<typeof microphone> | null>(null)
  const [stats, setStats] = useState<MicStats>()
  const [status, setStatus] = useState<TranscriptionStatus>("Idle")
  const [listening, setListening] = useState(false)
  const [draft, setDraft] = useState("")
  const [audioState, setAudioState] = useState<MicAudio>()
  const [audioNotice, setAudioNotice] = useState("")
  const [error, setError] = useState("")

  useEffect(() => () => active.current?.stop(true), [])
  useEffect(() => {
    const offline = () => active.current?.setConnected(false)
    const online = () => active.current?.setConnected(true)
    window.addEventListener("offline", offline)
    window.addEventListener("online", online)
    return () => {
      window.removeEventListener("offline", offline)
      window.removeEventListener("online", online)
    }
  }, [])

  function start(final: FinalTurn) {
    if (active.current) return
    setStats(undefined)
    setError("")
    setAudioNotice("")
    setDraft("Waiting for microphone access…")
    setListening(true)
    const session = microphone({
      status: setStatus,
      stats: setStats,
      token: (resume) => token({ code, hostKey, resume }),
      audioNotice: setAudioNotice,
      audioState: setAudioState,
      relay: (track, streamId, failed, ready) =>
        openLiveAudio({
          track,
          sender,
          failed,
          ticket: () => join({ code, hostKey, streamId }),
          published: async (active) => {
            const accepted = await setLive({ code, hostKey, streamId, active })
            if (accepted && active) ready()
            return accepted
          },
        }),
      upload: (clip) => original({ ...clip, code, hostKey }),
      final,
      draft: setDraft,
      error: setError,
      done: () => {
        active.current = null
        setListening(false)
        setDraft("")
      },
    })
    active.current = session
    void session.start()
  }
  return {
    start,
    stop: () => active.current?.stop(),
    shutdown: async () => {
      const session = active.current
      session?.stop()
      await session?.finished
    },
    status,
    stats,
    listening,
    draft,
    error,
    audioNotice,
    audioState,
  }
}
