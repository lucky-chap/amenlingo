"use client"

import {
  useImperativeHandle,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react"
import { Languages, Mic, MicOff, Send } from "lucide-react"
import { useConvexConnectionState, useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { HostSettings } from "@/components/host-settings"
import { useMicrophone } from "@/hooks/use-microphone"
import { report } from "@/lib/report"
import { storm } from "@/lib/sermons"
import { serviceError, type Caption, type Words } from "@/lib/service"
import { loadTranslators, translate, type Translators } from "@/lib/translation"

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
    // A new utterance can arrive before translation of the previous one ends.
    queue.current = queue.current
      .then(async () => {
        if (backlog.current < 10) setError("")
        const browser = translators.current
        const text = browser ? await translate(input, browser) : input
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
        {settings && isWebSocketConnected && (
          <p className="muted">
            {settings.speech
              ? "AssemblyAI transcribes your mic and voices translated captions. Listeners hear your original audio in English. Get consent before starting. Speech runs for up to 30 minutes."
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
                    ? "Groq translates missing French and Spanish captions on the server. Manual or browser translations take priority."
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
          <VoiceStatus code={code} lang="fr" sequence={latest.sequence} />
          <VoiceStatus code={code} lang="es" sequence={latest.sequence} />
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
  sequence,
}: {
  code: string
  lang: "fr" | "es"
  sequence: number
}) {
  const status = useQuery(api.audio.channel, { code, lang })?.find(
    (c) => c.sequence === sequence
  )?.status
  useEffect(() => {
    if (status === "failed") report("AudioUnavailable")
  }, [status, sequence])
  if (!status) return null
  return (
    <small className="muted">
      {lang === "fr" ? "French" : "Spanish"} audio · {status}{" "}
    </small>
  )
}
