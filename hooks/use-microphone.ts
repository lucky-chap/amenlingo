import type { Announcement } from "@/lib/reference-packet"
import { useEffect, useRef, useState } from "react"
import { useAction, useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { openLiveAudio } from "@/lib/live-audio"
import {
  microphone,
  type FinalTurn,
  type TranscriptionStatus,
  type MicAudio,
} from "@/lib/live-mic"

export function useMicrophone(
  code: string,
  hostKey: string,
  connected: boolean
) {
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
  const [status, setStatus] = useState<TranscriptionStatus>("Idle")
  const [listening, setListening] = useState(false)
  const [draft, setDraft] = useState("")
  const [audioState, setAudioState] = useState<MicAudio>()
  const [audioNotice, setAudioNotice] = useState("")
  const [error, setError] = useState("")

  useEffect(() => () => active.current?.stop(true), [])
  useEffect(() => {
    const offline = () => active.current?.setConnected(false)
    const online = () => active.current?.setConnected(connected)
    window.addEventListener("offline", offline)
    window.addEventListener("online", online)
    // Allow brief Convex reconnects without tearing down healthy speech.
    const timer = connected ? undefined : setTimeout(offline, 4000)
    if (connected) active.current?.setConnected(navigator.onLine !== false)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("offline", offline)
      window.removeEventListener("online", online)
    }
  }, [connected])

  function start(final: FinalTurn) {
    if (active.current) return
    setError("")
    setAudioNotice("")
    setDraft("Waiting for microphone access…")
    setListening(true)
    const session = microphone({
      status: setStatus,
      token: () => token({ code, hostKey }),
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
    shutdown: () => active.current?.stop(true),
    status: !connected && status !== "Offline" ? "Reconnecting" : status,
    listening,
    draft,
    error,
    audioNotice,
    audioState,
  }
}
