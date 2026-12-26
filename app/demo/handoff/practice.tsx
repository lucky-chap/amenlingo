"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, Mic, Play, Square } from "lucide-react"
import { Header } from "@/components/header"
import { narrate } from "@/lib/narration"
import { neighbor } from "@/lib/sermons"

const lines = neighbor.captions.slice(2, 5)
const labels = {
  idle: "Automatic French",
  pastor: "Pastor speaking",
  automatic: "Automatic French voice",
  ready: "Your turn · Pastor paused",
  permission: "Allow microphone access",
  recording: "Recording · 60 seconds maximum",
  saving: "Preparing playback…",
  review: "Listen back to your French",
  done: "Line complete",
}
type Phase = keyof typeof labels

export default function SoloHandoff() {
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>("idle")
  const [message, setMessage] = useState("")
  const [preview, setPreview] = useState("")
  const speech = useRef<ReturnType<typeof narrate> | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const generation = useRef(0)
  const audio = useRef<HTMLAudioElement>(null)
  const line = lines[index]
  const personal = index === 1
  const speaking = phase === "pastor" || phase === "automatic"

  const releaseMic = useCallback(() => {
    clearTimeout(timer.current)
    const mic = recorder.current
    recorder.current = null
    if (!mic) return
    if (mic.state !== "inactive") mic.stop()
    mic.stream.getTracks().forEach((track) => track.stop())
  }, [])
  const cancel = useCallback(() => {
    generation.current++
    speech.current?.cancel()
    releaseMic()
    audio.current?.pause()
  }, [releaseMic])
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview]
  )
  useEffect(() => {
    function interrupt() {
      if (!document.hidden) return
      cancel()
      setPhase((previous) =>
        ["recording", "saving", "permission"].includes(previous)
          ? "ready"
          : previous === "pastor" || previous === "automatic"
            ? "idle"
            : previous
      )
    }
    document.addEventListener("visibilitychange", interrupt)
    return () => {
      document.removeEventListener("visibilitychange", interrupt)
      cancel()
    }
  }, [cancel])

  function play(next: number) {
    cancel()
    setPreview("")
    const run = generation.current
    setIndex(next)
    setMessage("")
    function speak(lang: "en" | "fr") {
      setPhase(lang === "en" ? "pastor" : "automatic")
      function advance() {
        if (run !== generation.current) return
        if (lang === "en" && next !== 1) speak("fr")
        else setPhase(next === 1 ? "ready" : "done")
      }
      speech.current = narrate(lines[next][lang], lang, advance, () => {
        if (run !== generation.current) return
        setMessage("A browser voice is unavailable. Follow the text below.")
        advance()
      })
      speech.current.play()
    }
    speak("en")
  }

  function finish() {
    const mic = recorder.current
    if (!mic || mic.state === "inactive") return
    setPhase("saving")
    releaseMic()
  }

  async function record() {
    cancel()
    setPreview("")
    const run = generation.current
    setMessage("")
    setPhase("permission")
    let stream: MediaStream | undefined
    function failed() {
      if (run !== generation.current) return
      cancel()
      setPhase("ready")
      setMessage(
        "Couldn’t record. Check microphone permissions or practice aloud without recording."
      )
    }
    try {
      if (typeof MediaRecorder === "undefined") throw Error()
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (run !== generation.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const mic = new MediaRecorder(stream)
      recorder.current = mic
      const parts: Blob[] = []
      mic.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data)
      }
      mic.onerror = failed
      mic.onstop = () => {
        if (run !== generation.current) return
        releaseMic()
        if (!parts.length) return failed()
        setPreview(
          URL.createObjectURL(
            new Blob(parts, { type: mic.mimeType || parts[0].type })
          )
        )
        setPhase("review")
      }
      mic.start()
      setPhase("recording")
      timer.current = window.setTimeout(finish, 60000)
    } catch {
      stream?.getTracks().forEach((track) => track.stop())
      failed()
    }
  }

  function skip() {
    cancel()
    setPhase(personal ? "ready" : "done")
  }
  return (
    <>
      <Header />
      <main className="room solo">
        <Link className="text-link" href="/demo">
          <ArrowLeft size={16} /> Sample sermon
        </Link>
        <h1>Practice handoff solo</h1>
        <p>
          The demo plays the pastor. You’ll interpret one line in French, then
          hand back to the automatic voice.
        </p>
        <section className="card">
          <div className="row">
            <strong role="status">
              {phase === "done" && index === 2
                ? "Back on automatic French"
                : labels[phase]}
            </strong>
            <span className="muted">{index + 1} / 3</span>
          </div>
          <div className="solo-lines">
            <h2>Pastor · English</h2>
            <p>{line.en}</p>
            <h2>{personal ? "Your French script" : "French listener"}</h2>
            <p lang="fr">{line.fr}</p>
          </div>
          {phase === "review" && (
            <audio
              aria-label="Your French recording"
              ref={audio}
              src={preview}
              controls
            />
          )}
          {message && (
            <p className="muted" role="alert">
              {message}
            </p>
          )}
          <div className="actions">
            {phase === "idle" && (
              <button className="primary" onClick={() => play(index)}>
                <Play size={17} />
                {index ? "Replay line" : "Start rehearsal"}
              </button>
            )}
            {speaking && (
              <button className="outline" onClick={skip}>
                Skip audio
              </button>
            )}
            {phase === "done" && index === 0 && (
              <button className="primary" onClick={() => play(1)}>
                Take over French
              </button>
            )}
            {phase === "ready" && (
              <button className="primary" onClick={record}>
                <Mic size={17} />
                Record my French
              </button>
            )}
            {phase === "permission" && (
              <button className="outline" onClick={skip}>
                Cancel
              </button>
            )}
            {phase === "recording" && (
              <button className="danger" onClick={finish}>
                <Square size={16} />
                Stop recording
              </button>
            )}
            {(phase === "ready" || phase === "review") && (
              <button
                className={phase === "review" ? "primary" : "outline"}
                onClick={() => play(2)}
              >
                Return to AI
              </button>
            )}
            {phase === "review" && (
              <button className="outline" onClick={record}>
                Record again
              </button>
            )}
            {phase === "done" && index === 2 && (
              <button className="primary" onClick={() => play(0)}>
                Practice again
              </button>
            )}
            {(phase === "done" || phase === "ready") && (
              <button className="text-link" onClick={() => play(index)}>
                Replay line
              </button>
            )}
          </div>
          {phase === "ready" && (
            <p className="muted">
              No microphone? Read the French aloud, then choose Return to AI.
            </p>
          )}
        </section>
        <p className="muted">
          Private simulation · No room or invite needed. Your recording stays in
          this tab and is discarded when you return to AI or leave.
        </p>
      </main>
    </>
  )
}
