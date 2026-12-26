"use client"

import { use, useEffect, useRef, useState } from "react"
import {
  useAction,
  useConvexConnectionState,
  useMutation,
  useQuery,
} from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "@/convex/_generated/api"
import { MicCheck } from "@/components/mic-check"
import { openLiveAudio } from "@/lib/live-audio"

type Session = FunctionReturnType<typeof api.handoff.redeem>
export default function Interpret({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = use(params)
  const [session, setSession] = useState<Session>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const redeem = useMutation(api.handoff.redeem)
  const secret = useRef("")
  useEffect(() => {
    if (location.hash) {
      secret.current = location.hash.slice(1)
      history.replaceState(history.state, "", location.pathname)
    }
  }, [])
  return (
    <section className="card create interpretation">
      <h1>French interpreter</h1>
      {session ? (
        <Booth code={code} session={session} />
      ) : (
        <>
          <p>
            Use headphones on a separate device. Joining lets you hear the
            pastor. Your microphone stays private until you confirm a takeover.
          </p>
          <button
            className="primary"
            disabled={busy || !!error}
            onClick={async () => {
              setBusy(true)
              try {
                setSession(await redeem({ code, secret: secret.current }))
                secret.current = ""
              } catch {
                setError(
                  "This invitation is unavailable. Ask the host for a new link."
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? "Joining…" : "Join rehearsal"}
          </button>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  )
}

function Booth({ code, session }: { code: string; session: Session }) {
  const { key, id, stream } = session
  const state = useQuery(api.handoff.status, { code, credential: key })
  const update = useMutation(api.handoff.update)
  const token = useAction(api.livekit.interpret)
  const join = useAction(api.livekit.join)
  const { isWebSocketConnected } = useConvexConnectionState()
  const [tested, test] = useState(false)
  const [heard, hear] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [closed, close] = useState(false)
  const monitor = useRef<HTMLAudioElement>(null)
  const publisher = useRef<(() => void) | null>(null)
  const active = useRef(false)
  const authorized = state?.id === id && !closed && isWebSocketConnected
  useEffect(() => {
    if (!authorized) return
    active.current = true
    const audio = monitor.current!
    function stop() {
      if (!active.current) return
      active.current = false
      publisher.current?.()
      close(true)
      void update({ code, key, id, event: "stop" }).catch(() => {})
    }
    const disconnect = openLiveAudio({
      audio: true,
      ticket: () => join({ code, streamId: stream }),
      receive: () => {},
      failed: stop,
      listen: (track) => {
        audio.srcObject = track ? new MediaStream([track]) : null
        if (track) void audio.play().catch(() => {})
      },
    })
    const heartbeat = setInterval(
      () => void update({ code, key, id, event: "beat" }).catch(stop),
      3000
    )
    window.addEventListener("pagehide", stop)
    return () => {
      active.current = false
      clearInterval(heartbeat)
      window.removeEventListener("pagehide", stop)
      disconnect()
      if (publisher.current) {
        publisher.current()
        close(true)
        void update({ code, key, id, event: "stop" }).catch(() => {})
      }
      publisher.current = null
    }
  }, [authorized, code, id, key, stream, join, update])
  if (state === undefined) return <p>Connecting…</p>
  if (!authorized)
    return (
      <p role="status">
        Session closed. Ask the host for a new invitation to return.
      </p>
    )
  function stop() {
    active.current = false
    publisher.current?.()
    close(true)
    void update({ code, key, id, event: "stop" }).catch(() => {})
  }
  async function publish() {
    setBusy(true)
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true })
      const track = media.getAudioTracks()[0]
      if (!active.current) {
        track.stop()
        return
      }
      track.onended = stop
      const disconnect = openLiveAudio({
        track,
        sender: { current: null },
        ticket: () => token({ code, key, id }),
        failed: stop,
        published: async (on) => {
          if (!on) {
            if (active.current) stop()
            return false
          }
          if (!active.current) return false
          await update({ code, key, id, event: "live" })
          return active.current
        },
      })
      publisher.current = () => {
        track.stop()
        disconnect()
      }
    } catch {
      stop()
    }
  }
  return (
    <>
      <p className="muted">English monitor · Headphones required</p>
      <audio
        ref={monitor}
        controls
        playsInline
        onPlaying={() => hear(true)}
        onPause={() => hear(false)}
      />
      {state.phase === "joined" && (
        <>
          <MicCheck onCheck={test} />
          <button
            className="primary"
            disabled={!heard || !tested}
            onClick={() =>
              void update({ code, key, id, event: "ready" }).catch(() =>
                setError("Could not mark ready.")
              )
            }
          >
            I can hear the pastor · Ready
          </button>
        </>
      )}
      {state.phase === "ready" && (
        <p role="status">Ready. Waiting for the host to request a takeover.</p>
      )}
      {state.phase === "requested" && (
        <>
          <p>
            The host requested French interpretation. Confirm within 15 seconds.
            Going live broadcasts your microphone to listeners.
          </p>
          <button
            className="primary"
            disabled={busy || !heard}
            onClick={publish}
          >
            Go live in French
          </button>
        </>
      )}
      {state.phase === "publishing" && (
        <strong role="status">Connecting microphone…</strong>
      )}
      {state.phase === "live" && (
        <strong role="status">Live · Your microphone is broadcasting</strong>
      )}
      <button className="danger" onClick={stop}>
        {busy ? "Stop interpreting" : "Leave session"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  )
}
