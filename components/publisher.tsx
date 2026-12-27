"use client"

import {
  useImperativeHandle,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react"
import { CircleCheck, Mic, MicOff, Send } from "lucide-react"
import type { FunctionReturnType } from "convex/server"
import {
  useConvex,
  useConvexConnectionState,
  useMutation,
  useQuery,
} from "convex/react"
import { api } from "@/convex/_generated/api"
import { MicCheck } from "./mic-check"
import { useMicrophone } from "@/hooks/use-microphone"
import { report } from "@/lib/report"
import { storm } from "@/lib/sermons"
import { serviceError, type Caption, type Words } from "@/lib/service"
export function Publisher({
  study,
  attendance,
  shutdownRef,
  code,
  hostKey,
  captions,
}: {
  study: boolean
  attendance?: boolean
  shutdownRef: Ref<() => Promise<void>>
  code: string
  hostKey: string
  captions: Caption[]
}) {
  const [held, setHeld] = useState<Caption>()
  const newest = captions.at(-1)
  const latest = held
    ? (captions.find((line) => line.sequence === held.sequence) ?? held)
    : newest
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
  const [pending, setPending] = useState(0)
  const [error, setError] = useState("")
  const [words, setWords] = useState<Words>({ en: "" })
  const [prepared, setPrepared] = useState(false)
  const [step, setStep] = useState(0)
  const queue = useRef(Promise.resolve())
  const [missed, setMissed] = useState(0)
  const backlog = useRef(0)
  const failedSends = useRef(0)
  useImperativeHandle(
    shutdownRef,
    () => async () => {
      const failures = failedSends.current
      await mic.shutdown()
      // The final transcription callback can enqueue a caption during shutdown.
      await queue.current
      if (failedSends.current !== failures)
        throw new Error("Final caption failed")
    },
    [mic]
  )

  function send(
    input: Words,
    typed: boolean,
    turnId: string = crypto.randomUUID(),
    capturedAt = Date.now()
  ) {
    if (backlog.current >= 10) {
      failedSends.current++
      setMissed((count) => count + 1)
      return
    }
    backlog.current++
    setPending((count) => count + 1)
    queue.current = queue.current
      .then(async () => {
        if (backlog.current < 10) setError("")
        await publish({
          code,
          hostKey,
          turnId,
          capturedAt,
          ...input,
        })
        if (typed) {
          setWords({ en: "" })
          setPrepared(false)
        }
      })
      .catch((err) => {
        failedSends.current++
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

  const checking = !isWebSocketConnected || !settings || loadingTerms
  const ready =
    !checking && settings?.speech && settings.translation && !pending
  const starting = mic.listening && mic.status === "Connecting"
  function progress() {
    if (!isWebSocketConnected) return "Reconnecting to the room…"
    if (!settings) return "Checking available services…"
    if (loadingTerms) return "Loading room settings and glossary…"
    if (!settings.speech)
      return "Transcription unavailable. You can still type captions."
    if (!settings.translation)
      return "Set the Cloudflare account ID and API token in Convex to start."
    if (!mic.listening)
      return pending
        ? "Finishing captions…"
        : "Ready to start · Allow microphone access when prompted."
    if (starting)
      return mic.draft.startsWith("Waiting")
        ? mic.draft
        : "Connecting to AssemblyAI…"
    if (mic.status !== "Live") return "Transcription · " + mic.status
    return mic.audioState === "connecting"
      ? "Connecting to LiveKit…"
      : "Transcription · Live"
  }
  return (
    <div className="studio">
      <div className="card composer">
        <div className="row service-start">
          <h2>Live captions</h2>
          <button
            className={mic.listening ? "danger" : "primary"}
            disabled={mic.listening ? mic.status === "Finishing" : !ready}
            onClick={() =>
              mic.listening
                ? mic.stop()
                : mic.start((en, id, at) => send({ en }, false, id, at))
            }
          >
            {mic.listening ? <MicOff size={18} /> : <Mic size={18} />}
            {starting
              ? "Cancel"
              : mic.listening
                ? "Pause service"
                : "Start service"}
          </button>
        </div>
        <div className="service-health" role="status">
          <strong
            className={
              checking ||
              starting ||
              mic.status === "Reconnecting" ||
              mic.audioState === "connecting"
                ? "connecting"
                : ""
            }
          >
            {progress()}
          </strong>
          <dl>
            {(
              [
                [
                  "Room",
                  !isWebSocketConnected
                    ? "Reconnecting…"
                    : loadingTerms
                      ? "Loading…"
                      : "Connected",
                  isWebSocketConnected && !loadingTerms,
                ],
                [
                  "AssemblyAI",
                  !settings
                    ? "Checking…"
                    : !settings.speech
                      ? "Unavailable"
                      : mic.listening
                        ? mic.status
                        : "Configured",
                  settings?.speech && (!mic.listening || mic.status === "Live"),
                ],
                [
                  "Cloudflare AI",
                  !settings
                    ? "Checking…"
                    : !settings.translation
                      ? "Unavailable"
                      : "English → French & Spanish",
                  settings?.translation && isWebSocketConnected && !error,
                ],
                [
                  "English audio",
                  !settings
                    ? "Checking…"
                    : mic.audioState === "livekit"
                      ? "LiveKit · Live"
                      : mic.audioState === "connecting"
                        ? "LiveKit · Connecting…"
                        : mic.audioState === "clips" || !settings.livekit
                          ? "Short clips"
                          : "LiveKit · Standby",
                  !!settings &&
                    (!mic.listening ||
                      mic.audioState === "livekit" ||
                      (mic.audioState === "clips" && !settings.livekit)) &&
                    !mic.audioNotice,
                ],
              ] as const
            ).map(([name, value, available]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  {value}
                  {available && (
                    <CircleCheck
                      className="service-check"
                      size={17}
                      aria-hidden="true"
                    />
                  )}
                </dd>
              </div>
            ))}
          </dl>
          {!!mic.stats?.bufferedMs && (
            <p>
              Speech queued · {(mic.stats.bufferedMs / 1000).toFixed(1)} of 10
              seconds
            </p>
          )}
          {!!mic.stats?.droppedMs && (
            <p role="alert">
              Unsent audio lost · {(mic.stats.droppedMs / 1000).toFixed(1)}{" "}
              seconds
            </p>
          )}
          {pending > 0 && <p>Captions pending · {pending} of 10</p>}
          {mic.audioState === "clips" && settings?.livekit && (
            <p>LiveKit unavailable. Short clips may lag.</p>
          )}
          {mic.listening && (
            <a
              className="listener-link"
              target="_blank"
              rel="noreferrer"
              href={`/listen/${code}`}
            >
              Open listener view ↗
            </a>
          )}
        </div>
        {mic.error && <p role="alert">{mic.error}</p>}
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
          </div>
        )}
        {!mic.listening && <MicCheck />}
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
        {settings && isWebSocketConnected && (
          <p className="muted">
            {settings.speech
              ? "English carries your microphone. AssemblyAI transcribes it and voices French and Spanish translations. Get consent before starting. Speech runs for up to 30 minutes."
              : "This room’s Convex backend has no AssemblyAI key. Set ASSEMBLYAI_API_KEY there to enable the mic and shared voices. Typed captions still work."}
          </p>
        )}
        {mic.audioNotice && <p role="alert">{mic.audioNotice}</p>}

        {mic.status === "Live" && (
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
          <div className="row">
            <h2>
              {held ? "Held caption" : "Last sent"} · #{latest.sequence}
            </h2>
            <button
              type="button"
              className="text-link"
              onClick={() => setHeld(held ? undefined : latest)}
            >
              {held ? "Back to latest" : "Hold caption"}
            </button>
          </div>
          <small className="muted">
            {held
              ? "New captions still go to listeners."
              : "Updates with each published caption."}
          </small>
          {study && <Teachings code={code} hostKey={hostKey} latest={latest} />}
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
  async function retry(text: string) {
    setBusy(true)
    setProblem("")
    try {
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
