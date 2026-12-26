import Link from "next/link"
import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { serviceError } from "@/lib/service"

const descriptions = {
  invited: "Invitation pending",
  joined: "Checking headphones and microphone",
  ready: "Interpreter ready",
  requested: "Waiting for confirmation",
  publishing: "Connecting microphone",
  live: "Live interpreter",
}

export function InterpreterControls({
  listening,
  enabled,
  requirement,
  code,
  hostKey,
  live,
}: {
  listening: boolean
  enabled: boolean
  requirement: string
  code: string
  hostKey: string
  live: boolean
}) {
  const state = useQuery(
    api.handoff.status,
    enabled ? { code, credential: hostKey } : "skip"
  )
  const enable = useMutation(api.handoff.enable)
  const invite = useMutation(api.handoff.invite)
  const control = useMutation(api.handoff.control)
  const [url, setUrl] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [copied, setCopied] = useState(false)
  async function change(request = false) {
    setBusy(true)
    setMessage("")
    try {
      if (!enabled) {
        await enable({ code, hostKey })
      } else if (!state) {
        setCopied(false)
        const secret = await invite({ code, hostKey })
        setUrl(location.origin + "/interpret/" + code + "#" + secret)
      } else {
        await control({ code, hostKey, id: state.id, request })
        setUrl("")
      }
    } catch (error) {
      setMessage(
        serviceError(
          error,
          enabled
            ? "Could not update interpretation."
            : "Could not enable handoff. Check the connection and Convex version, or select handoff when creating a service."
        )
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <section
      className="interpretation metrics"
      aria-label="Interpreter handoff"
    >
      <strong>Interpreter handoff · French</strong>
      <p className="muted" role="status">
        {state
          ? descriptions[state.phase]
          : requirement ||
            (!enabled
              ? "Private rehearsals only. AI voices keep running."
              : live
                ? "Invite a trusted interpreter. Request takeover when they’re ready."
                : "Start the service with LiveKit to invite an interpreter.")}
      </p>
      {listening ? (
        <p className="muted">
          Live handoff needs a second person. Pause the service to practice
          solo.
        </p>
      ) : (
        <Link
          className="text-link"
          href="/demo/handoff"
          target="_blank"
          rel="noopener noreferrer"
        >
          Practice handoff solo ↗
        </Link>
      )}
      {state?.phase === "invited" && url && (
        <>
          <p className="muted">
            Private one-use link · Expires in five minutes
          </p>
          <input
            aria-label="Private interpreter link"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="text-link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url)
                setCopied(true)
              } catch {
                setMessage("Select the private link and copy it manually.")
              }
            }}
          >
            {copied ? "Copied" : "Copy private link"}
          </button>
        </>
      )}
      <div className="actions">
        {state?.phase === "ready" && (
          <button
            className="primary"
            disabled={busy || !live}
            onClick={() => change(true)}
          >
            Request takeover
          </button>
        )}
        <button
          className="outline"
          disabled={
            busy ||
            (!enabled
              ? !!requirement
              : state === undefined || (!live && !state))
          }
          onClick={() => change()}
        >
          {!enabled
            ? "Enable handoff"
            : !state
              ? "Invite interpreter"
              : state.phase === "live"
                ? "Return to AI"
                : "Cancel session"}
        </button>
      </div>
      {message && <p role="alert">{message}</p>}
    </section>
  )
}
