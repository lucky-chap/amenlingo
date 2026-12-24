"use client"

import {
  useImperativeHandle,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react"
import { Languages, Mic, MicOff, Radio, Send } from "lucide-react"
import { useConvexConnectionState, useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { HostSettings } from "@/components/host-settings"
import { ScriptureSettings } from "./scripture-settings"
import { useMicrophone } from "@/hooks/use-microphone"
import { report } from "@/lib/report"
import { storm } from "@/lib/sermons"
import { serviceError, type Caption, type Words } from "@/lib/service"
import {
  installedTranslators,
  loadTranslators,
  translate,
  type Translators,
} from "@/lib/translation"

export function Publisher({
  shutdownRef,
  code,
  hostKey,
  latest,
}: {
  shutdownRef: Ref<() => void>
  code: string
  hostKey: string
  latest?: Caption
}) {
  const publish = useMutation(api.rooms.publish)
  const { isWebSocketConnected } = useConvexConnectionState()
  const settings = useQuery(api.rooms.settings)
  const mic = useMicrophone(code, hostKey, isWebSocketConnected)
  useImperativeHandle(shutdownRef, () => mic.shutdown, [mic.shutdown])
  const translators = useRef<Translators | null>(null)
  const download = useRef<AbortController | null>(null)
  const [mode, setMode] = useState<"off" | "loading" | "ready" | "manual">(
    "off"
  )
  const [pending, setPending] = useState(0)
  const [error, setError] = useState("")
  const [words, setWords] = useState<Words>({ en: "" })
  const [prepared, setPrepared] = useState(false)
  const [step, setStep] = useState(0)
  const queue = useRef(Promise.resolve())
  const backlog = useRef(0)

  useEffect(
    () => () => {
      download.current?.abort()
      translators.current?.fr.destroy()
      translators.current?.es.destroy()
    },
    []
  )

  const installed = useRef<Partial<Translators>>({})
  useEffect(() => {
    if (!settings?.translation || mode !== "off") return
    const controller = new AbortController()
    void installedTranslators(controller.signal).then((packs) => {
      if (controller.signal.aborted) {
        packs.fr?.destroy()
        packs.es?.destroy()
      } else installed.current = packs
    })
    return () => {
      controller.abort()
      installed.current.fr?.destroy()
      installed.current.es?.destroy()
      installed.current = {}
    }
  }, [settings?.translation, mode])

  async function toggleTranslation() {
    if (mode === "ready" || mode === "loading") {
      download.current?.abort()
      translators.current?.fr.destroy()
      translators.current?.es.destroy()
      translators.current = null
      setMode("off")
      return
    }
    const controller = new AbortController()
    download.current = controller
    const timeout = window.setTimeout(() => {
      controller.abort()
      setMode("manual")
    }, 90000)
    controller.signal.onabort = () => clearTimeout(timeout)
    setMode("loading")
    try {
      translators.current = await loadTranslators(controller.signal)
      setMode("ready")
    } catch {
      if (!controller.signal.aborted) setMode("manual")
    } finally {
      clearTimeout(timeout)
    }
  }

  function send(
    input: Words,
    typed: boolean,
    turnId: string = crypto.randomUUID(),
    capturedAt = Date.now()
  ) {
    if (++backlog.current === 10) {
      mic.stop()
      setError(
        "Mic stopped so pending captions can catch up. Restart when ready."
      )
    }
    setPending((count) => count + 1)
    // Start local translation immediately. Only publication needs to wait for
    // earlier turns, including any still awaiting a Convex acknowledgement.
    const browser = translators.current
    const translation = translate(input, browser ?? installed.current)
    queue.current = queue.current
      .then(async () => {
        if (backlog.current < 10) setError("")
        const text = await translation
        if (browser && (!text.fr || !text.es)) {
          setError(
            "Some translations failed. Listeners will see English for the missing text."
          )
        }
        await publish({
          code,
          hostKey,
          turnId,
          capturedAt,
          browserTranslated: !!browser,
          ...text,
        })
        if (typed) {
          setWords({ en: "" })
          setPrepared(false)
        }
      })
      .catch((err) => {
        report("Caption")
        setError(
          serviceError(
            err,
            "Could not send caption. Check your connection and try again."
          )
        )
      })
      .finally(() => {
        backlog.current--
        setPending((count) => count - 1)
      })
  }

  return (
    <div className="studio">
      <div className="card composer">
        <h2>Live captions</h2>
        <HostSettings />
        <ScriptureSettings code={code} hostKey={hostKey} />
        <div className="actions">
          <button
            className={mic.listening ? "danger" : "primary"}
            disabled={
              !mic.listening && (!isWebSocketConnected || !settings?.speech)
            }
            onClick={() =>
              mic.listening
                ? mic.stop()
                : mic.start((en, id, at) => send({ en }, false, id, at))
            }
          >
            {mic.listening ? (
              <>
                <MicOff size={18} />
                Stop mic
              </>
            ) : (
              <>
                <Mic size={18} />
                Start mic
              </>
            )}
          </button>
          <button
            className="outline"
            disabled={pending > 0}
            aria-pressed={mode === "ready"}
            onClick={toggleTranslation}
          >
            <Languages size={18} />
            {mode === "loading"
              ? "Cancel download"
              : mode === "ready"
                ? "Auto-translate on"
                : "Browser translation"}
          </button>
        </div>
        {mic.audioState && (
          <div className="audio-source" role="status">
            <Radio size={17} aria-hidden />
            <div>
              <strong>
                {mic.audioState === "livekit"
                  ? "Original microphone · LiveKit"
                  : mic.audioState === "connecting"
                    ? "Connecting to LiveKit…"
                    : "Original microphone · Short clips"}
              </strong>
              <p className="muted">
                {mic.audioState === "clips" ? (
                  settings?.livekit === false ? (
                    "LiveKit is off on this Convex backend. Check the LiveKit settings and restart the mic."
                  ) : (
                    "LiveKit is unavailable for this session. English audio may lag."
                  )
                ) : (
                  <>
                    <a
                      className="listener-link"
                      target="_blank"
                      rel="noreferrer"
                      href={`/listen/${code}`}
                    >
                      Open listener view
                    </a>{" "}
                    and select English to hear the mic.
                  </>
                )}
              </p>
            </div>
          </div>
        )}
        {settings && isWebSocketConnected && (
          <p className="muted">
            {settings.speech
              ? "English carries your microphone. AssemblyAI transcribes it and voices French and Spanish translations. Get consent before starting. Speech runs for up to 30 minutes."
              : "This room’s Convex backend has no AssemblyAI key. Set ASSEMBLYAI_API_KEY there to enable the mic and shared voices. Typed captions still work."}
          </p>
        )}
        {mic.audioNotice && <p role="alert">{mic.audioNotice}</p>}
        {mic.error && <p role="alert">{mic.error}</p>}
        {mic.listening && (
          <p className="draft">{mic.draft || "Listening for English…"}</p>
        )}
        {settings && isWebSocketConnected && (
          <p role="status" className="hint">
            {mode === "manual"
              ? "Browser translation unavailable. Add translations by hand or use a sample line."
              : mode === "ready"
                ? "This browser translates English into French and Spanish. Manual translations take priority."
                : mode === "loading"
                  ? "Preparing French and Spanish language packs…"
                  : settings.translation
                    ? "Installed browser packs translate first. Groq fills missing languages. Manual translations take priority."
                    : "This backend has no Groq key. Use browser translation or add French and Spanish captions manually."}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (words.en.trim() && !pending) send(words, true)
          }}
        >
          <div className="row">
            <label htmlFor="english">Type a caption</label>
            <button
              type="button"
              className="text-link"
              disabled={pending > 0}
              onClick={() => {
                const { en, fr, es } = storm.captions[step]
                setWords({ en, fr, es })
                setPrepared(true)
                setStep((step + 1) % storm.captions.length)
              }}
            >
              Use sample line
            </button>
          </div>
          <textarea
            id="english"
            rows={3}
            value={words.en}
            placeholder="Enter a phrase in English…"
            readOnly={pending > 0}
            onChange={(e) => {
              // A new English line must not carry the sample's translations.
              setWords(
                prepared
                  ? { en: e.target.value }
                  : { ...words, en: e.target.value }
              )
              setPrepared(false)
            }}
            maxLength={600}
            required
          />
          <details>
            <summary>
              {words.fr || words.es
                ? "Review translations"
                : "Add translations"}
            </summary>
            {(["fr", "es"] as const).map((lang) => (
              <label key={lang}>
                {lang === "fr" ? "French" : "Spanish"}
                <textarea
                  lang={lang}
                  rows={2}
                  maxLength={600}
                  readOnly={pending > 0}
                  value={words[lang] ?? ""}
                  onChange={(e) =>
                    setWords({ ...words, [lang]: e.target.value })
                  }
                />
              </label>
            ))}
          </details>
          {error && <p role="alert">{error}</p>}
          <button
            className="primary"
            disabled={pending > 0 || !words.en.trim() || !isWebSocketConnected}
          >
            {pending > 0 ? "Sending…" : "Send caption"}
            <Send size={17} />
          </button>
        </form>
      </div>
      {latest && (
        <div className="card latest" aria-live="polite">
          <h2>Last sent</h2>
          <VoiceStatus
            key={"fr" + latest.sequence}
            code={code}
            hostKey={hostKey}
            lang="fr"
            line={latest}
          />
          <VoiceStatus
            key={"es" + latest.sequence}
            code={code}
            hostKey={hostKey}
            lang="es"
            line={latest}
          />
          <p>{latest.en}</p>
          {latest.fr && <p lang="fr">{latest.fr}</p>}
          {latest.es && <p lang="es">{latest.es}</p>}
        </div>
      )}
    </div>
  )
}

function VoiceStatus({
  code,
  lang,
  hostKey,
  line,
}: {
  code: string
  lang: "fr" | "es"
  line: Caption
  hostKey: string
}) {
  const { sequence } = line
  const repair = useMutation(api.rooms.repair)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  async function retry(text?: string) {
    setBusy(true)
    setProblem("")
    try {
      if (!text) {
        const local = await loadTranslators(AbortSignal.timeout(90000))
        try {
          text = await local[lang].translate(line.en, {
            signal: AbortSignal.timeout(7000),
          })
        } finally {
          local.fr.destroy()
          local.es.destroy()
        }
      }
      if (!text?.trim()) throw new Error()
      await repair({ code, hostKey, sequence, lang, text })
    } catch (error) {
      setProblem(
        serviceError(error, "Could not retry. Enter a translation below.")
      )
    } finally {
      setBusy(false)
    }
  }
  const clip = useQuery(api.audio.channel, { code, lang })?.find(
    (c) => c.sequence === sequence
  )
  const status = clip?.status
  useEffect(() => {
    if (status === "failed") report("AudioUnavailable")
  }, [status, sequence])
  if (!status) return null
  if (status === "failed" && !line[lang]) {
    const message = {
      limit: "Groq request limit reached.",
      access: "Groq denied access. Check the Convex API key.",
      model: "Groq model unavailable. Check GROQ_MODEL.",
      busy: "Groq is temporarily unavailable.",
      other: "No usable translation returned.",
    }[clip.translationFailure ?? "other"]
    return (
      <div>
        <p role="alert">
          {lang === "fr" ? "French" : "Spanish"} · {message}
        </p>
        <button
          className="text-link"
          disabled={busy}
          onClick={() => void retry()}
        >
          {busy ? "Retrying…" : "Retry with browser translation"}
        </button>
        {problem && <p role="alert">{problem}</p>}
        <details>
          <summary>Enter translation manually</summary>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void retry(String(new FormData(event.currentTarget).get("text")))
            }}
          >
            <input
              name="text"
              required
              maxLength={600}
              aria-label={
                lang === "fr" ? "French translation" : "Spanish translation"
              }
            />
            <button className="outline" disabled={busy}>
              Send translation
            </button>
          </form>
        </details>
      </div>
    )
  }
  return (
    <small className="muted">
      {lang === "fr" ? "French" : "Spanish"} audio · {status}{" "}
    </small>
  )
}
