import { useEffect, useRef, useState } from "react"
import { useAction, useMutation } from "convex/react"
import { api } from "@/convex/_generated/api"
import { openLiveAudio } from "@/lib/live-audio"
import { microphone, type FinalTurn, type MicAudio } from "@/lib/live-mic"

export function useMicrophone(
  code: string,
  hostKey: string,
  connected: boolean
) {
  const token = useAction(api.speech.token)
  const join = useAction(api.livekit.join)
  const setLive = useMutation(api.audio.setLive)
  const original = useMutation(api.audio.original)
  const active = useRef<ReturnType<typeof microphone> | null>(null)
  const [listening, setListening] = useState(false)
  const [draft, setDraft] = useState("")
  const [audioState, setAudioState] = useState<MicAudio>()
  const [audioNotice, setAudioNotice] = useState("")
  const [error, setError] = useState("")

  useEffect(() => () => active.current?.stop(true), [])
  useEffect(() => {
    if (connected) return
    const timer = setTimeout(() => {
      if (!active.current) return
      setError("Service disconnected. Restart the mic once connected.")
      active.current.stop()
    }, 8000)
    return () => clearTimeout(timer)
  }, [connected])

  function start(final: FinalTurn) {
    if (active.current) return
    setError("")
    setAudioNotice("")
    setDraft("Waiting for microphone access…")
    setListening(true)
    const session = microphone({
      token: () => token({ code, hostKey }),
      audioNotice: setAudioNotice,
      audioState: setAudioState,
      relay: (track, streamId, failed, ready) =>
        openLiveAudio({
          track,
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
    listening,
    draft,
    error,
    audioNotice,
    audioState,
  }
}
