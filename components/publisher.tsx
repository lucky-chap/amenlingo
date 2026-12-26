"use client"

import {
  useImperativeHandle,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react"
import { Languages, Mic, MicOff, Radio, Send } from "lucide-react"
import type { FunctionReturnType } from "convex/server"
import {
  useConvex,
  useConvexConnectionState,
  useMutation,
  useQuery,
} from "convex/react"
import { api } from "@/convex/_generated/api"
import { MicCheck } from "./mic-check"
import { HostSettings, TranslationSettings } from "@/components/host-settings"
import { ScriptureSettings } from "./scripture-settings"
import { useLanguagePacks } from "@/hooks/use-language-packs"
import { useMicrophone } from "@/hooks/use-microphone"
import { report } from "@/lib/report"
import { storm } from "@/lib/sermons"
import { serviceError, type Caption, type Words } from "@/lib/service"
import {
  loadTranslators,
  translate,
  translationEngine,
  translationRoute,
} from "@/lib/translation"

export function Publisher({
  study,
  attendance,
  shutdownRef,
  code,
  hostKey,
  latest,
}: {
  study: boolean
  attendance?: boolean
  shutdownRef: Ref<() => void>
  code: string
  hostKey: string
  latest?: Caption
}) {
  const [translationMs, recordTime] = useState<number>()
  const client = useConvex()
  const [dashboard, setDashboard] =
    useState<FunctionReturnType<typeof api.rooms.dashboard>>()
  useEffect(() => {
    if (!attendance) return
    let disposed = false
    let timer: ReturnType<typeof setTimeout>
    async function update() {
      try {
        const counts = await client.query(api.rooms.dashboard, {
          code,
          hostKey,
          refresh: Date.now(),
        })
        if (!disposed) setDashboard(counts)
      } catch {
        // The connection banner reports outages. Keep the active glossary.
      } finally {
        if (!disposed) timer = setTimeout(update, 10000)
      }
    }
    void update()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [attendance, client, code, hostKey])
  const glossary = dashboard?.glossary
  const loadingTerms = attendance && !dashboard
  const publish = useMutation(api.rooms.publish)
  const { isWebSocketConnected } = useConvexConnectionState()
  const settings = useQuery(api.rooms.settings)
  const mic = useMicrophone(code, hostKey)
  useImperativeHandle(shutdownRef, () => mic.shutdown, [mic.shutdown])
  const [engine, setEngine] = useState(() =>
    translationEngine(sessionStorage.getItem("translation-" + code))
  )
  const { mode, missing, translators, download } = useLanguagePacks(
    engine !== "cloud"
  )
  const route = translationRoute(
    engine,
    mode === "ready",
    !!settings?.translation
  )
  const [pending, setPending] = useState(0)
  const [error, setError] = useState("")
  const [words, setWords] = useState<Words>({ en: "" })
  const [prepared, setPrepared] = useState(false)
  const [step, setStep] = useState(0)
  const queue = useRef(Promise.resolve())
  const [missed, setMissed] = useState(0)
  const backlog = useRef(0)

  function send(
    input: Words,
    typed: boolean,
    turnId: string = crypto.randomUUID(),
    capturedAt = Date.now()
  ) {
    if (backlog.current >= 10) {
      setMissed((count) => count + 1)
      return
    }
    backlog.current++
    setPending((count) => count + 1)
    // Start local translation immediately. Only publication needs to wait for
    // earlier turns, including any still awaiting a Convex acknowledgement.
    const browser = engine === "cloud" ? null : translators.current
    const started = performance.now()
    const translation = translate(input, browser ?? {}, glossary).then(
      (text) => {
        if (browser && (!input.fr || !input.es) && text.fr && text.es)
          recordTime(Math.round(performance.now() - started))
        return text
      }
    )
    queue.current = queue.current
      .then(async () => {
        if (backlog.current < 10) setError("")
        const text = await translation
        if (browser && !route.cloud && (!text.fr || !text.es)) {
          setError(
            "Some translations failed. Check the last caption and retry the missing language."
          )
        }
        await publish({
          code,
          hostKey,
          turnId,
          capturedAt,
          browserTranslated:
            !route.cloud || !!(text.fr?.trim() && text.es?.trim()),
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
        {dashboard && (
          <div className="metrics">
            <p>
              Listeners · {dashboard.en} EN · {dashboard.fr} FR · {dashboard.es}{" "}
              ES
            </p>
            <p className="muted">
              {dashboard.limited ? "Latest 500 tabs" : "Active tabs"} in the
              last minute{glossary ? " · Glossary enabled" : ""}
            </p>
            {translationMs !== undefined && (
              <p className="muted">
                Last local translation · {translationMs} ms
              </p>
            )}
          </div>
        )}
        <TranslationSettings
          engine={engine}
          configured={!!settings?.translation}
          disabled={mic.listening || pending > 0}
          change={(value) => {
            sessionStorage.setItem("translation-" + code, value)
            setEngine(value)
            recordTime(undefined)
          }}
        />
        {!mic.listening && <MicCheck />}
        <ScriptureSettings code={code} hostKey={hostKey} />
        <p className="hint" role="status">
          {route.cloud && !route.local
            ? "Cloudflare AI ready · English → French and Spanish"
            : engine === "cloud"
              ? "Cloudflare AI is unavailable. Choose another engine."
              : mode === "checking"
                ? "Checking English to French and Spanish translation…"
                : mode === "unsupported"
                  ? "Browser translation is unavailable. Choose another engine or send typed captions below."
                  : mode === "loading"
                    ? "Preparing French and Spanish packs. Wait for both to finish before starting."
                    : mode === "download"
                      ? `Download ${missing.length === 1 ? "the " + missing[0] + " pack" : "the French and Spanish packs"} before starting. Translation runs on this device.`
                      : mode === "failed"
                        ? "Could not prepare both language packs. Check your connection and available storage, then retry."
                        : "Browser translation ready · English → French and Spanish"}
        </p>
        <div className="actions">
          {engine !== "cloud" &&
            !mic.listening &&
            ["download", "failed", "loading"].includes(mode) && (
              <button className="outline" onClick={download}>
                <Languages size={18} />
                {mode === "loading"
                  ? "Cancel download"
                  : mode === "failed"
                    ? "Retry language packs"
                    : "Download language packs"}
              </button>
            )}
          <button
            className={mic.listening ? "danger" : "primary"}
            disabled={
              !mic.listening &&
              (!isWebSocketConnected ||
                loadingTerms ||
                !settings?.speech ||
                !route.ready ||
                pending > 0)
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
                Pause service
              </>
            ) : (
              <>
                <Mic size={18} />
                Start service
              </>
            )}
          </button>
        </div>
        <p role="status" className="muted">
          Transcription · {mic.status}
        </p>
        {missed > 0 && (
          <p role="alert">
            Caption queue full. Skipped {missed} captions during this session.
            Check for missing references.
          </p>
        )}
        {(mic.listening || mic.stats) && (
          <details className="muted">
            <summary>Audio diagnostics</summary>
            <p>
              Convex · {isWebSocketConnected ? "Connected" : "Reconnecting"} ·{" "}
              {pending} captions pending
            </p>
            <p>
              English · {mic.audioState ?? "Inactive"} · AssemblyAI ·{" "}
              {mic.status}
            </p>
            <p>
              Speech interruptions · {mic.stats?.interruptions ?? 0} · Last
              socket close code · {mic.stats?.closeCode ?? "—"}
            </p>
            <p>
              Last recovery · {mic.stats?.recoveryMs ?? "—"} ms · First word to
              final · {mic.stats?.captionMs ?? "—"} ms
            </p>
            <p>
              Speech buffer · {mic.stats?.bufferedMs ?? 0} ms · Dropped ·{" "}
              {mic.stats?.droppedMs ?? 0} ms
            </p>
          </details>
        )}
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
                    "LiveKit is off on this Convex backend. Check the LiveKit settings and start the service again."
                  ) : (
                    "LiveKit is unavailable. English continues in short clips and may lag."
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
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!loadingTerms && words.en.trim() && !pending) send(words, true)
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
            disabled={
              loadingTerms ||
              pending > 0 ||
              !words.en.trim() ||
              !isWebSocketConnected
            }
          >
            {pending > 0 ? "Sending…" : "Send caption"}
            <Send size={17} />
          </button>
        </form>
      </div>
      {latest && (
        <div className="card latest" aria-live="polite">
          <h2>Last sent</h2>
          {study && <Teachings code={code} hostKey={hostKey} latest={latest} />}
          <VoiceStatus
            glossary={glossary}
            key={"fr" + latest.sequence}
            code={code}
            hostKey={hostKey}
            lang="fr"
            line={latest}
          />
          <VoiceStatus
            glossary={glossary}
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
  glossary,
  code,
  lang,
  hostKey,
  line,
}: {
  code: string
  lang: "fr" | "es"
  glossary?: string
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
          text = (
            await translate({ en: line.en }, { [lang]: local[lang] }, glossary)
          )[lang]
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
      limit: "Cloudflare Workers AI request limit reached.",
      access:
        "Cloudflare Workers AI denied access. Check the Cloudflare account and token in Convex.",
      model:
        "Cloudflare Workers AI model unavailable. Check CLOUDFLARE_AI_MODEL.",
      busy: "Cloudflare Workers AI is temporarily unavailable.",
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
      {lang === "fr" ? "French" : "Spanish"} audio · {status}
      {clip.translatedAt &&
        " · translated in " +
          (Math.max(0, clip.translatedAt - clip.capturedAt) / 1000).toFixed(1) +
          "s"}
      {clip.playableAt &&
        " · voice ready in " +
          (Math.max(0, clip.playableAt - clip.capturedAt) / 1000).toFixed(1) +
          "s"}{" "}
    </small>
  )
}

function Teachings({
  code,
  hostKey,
  latest,
}: {
  code: string
  hostKey: string
  latest: Caption
}) {
  const selected = useQuery(api.rooms.selections, { code, hostKey })
  const update = useMutation(api.rooms.teaching)
  const [error, setError] = useState("")
  async function choose(sequence: number, include: boolean) {
    try {
      setError("")
      await update({ code, hostKey, sequence, include })
    } catch (err) {
      setError(serviceError(err, "Could not update the guide."))
    }
  }
  return (
    <div>
      <button
        className="text-link"
        disabled={
          !selected ||
          selected.length >= 5 ||
          selected.some((c) => c.sequence === latest.sequence)
        }
        onClick={() => choose(latest.sequence, true)}
      >
        Add to key teachings
      </button>
      {!!selected?.length && (
        <details>
          <summary>Key teachings ({selected.length}/5)</summary>
          {selected.map((c) => (
            <div key={c.sequence}>
              {c.en}{" "}
              <button
                className="text-link"
                onClick={() => choose(c.sequence, false)}
              >
                Remove
              </button>
            </div>
          ))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
