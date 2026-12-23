import { useEffect, useRef, useState } from "react"
import { useAction, useMutation } from "convex/react"
import { api } from "@/convex/_generated/api"
import { microphone, type FinalTurn } from "@/lib/live-mic"

export function useMicrophone(
  code: string,
  hostKey: string,
  connected: boolean
) {
  const token = useAction(api.speech.token)
  const original = useMutation(api.audio.original)
  const active = useRef<ReturnType<typeof microphone> | null>(null)
  const [listening, setListening] = useState(false)
  const [draft, setDraft] = useState("")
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
  }
}
