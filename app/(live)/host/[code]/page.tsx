"use client"

import Link from "next/link"
import { use, useRef, useState } from "react"
import { Check, Copy, ExternalLink } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { Notice } from "@/components/header"
import { Publisher } from "@/components/publisher"
import { serviceError, type Room } from "@/lib/service"

export default function HostPage({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = use(params)
  const room = useQuery(api.rooms.watch, { code })
  if (room === undefined)
    return (
      <p className="center connecting" role="status">
        Opening service…
      </p>
    )
  if (!room) return <Notice>This service is unavailable or has expired.</Notice>
  if (room.ended)
    return (
      <Notice>
        Service ended.{" "}
        {room.guideId && (
          <Link
            className="text-link"
            href={"/recent/" + room.guideId + "?lang=en"}
          >
            Open study guide ↗
          </Link>
        )}
      </Notice>
    )
  return <Host key={code} code={code} room={room} />
}

function Host({ code, room }: { code: string; room: Room }) {
  const hostKey = useQuery(api.rooms.resume, { code })
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState("")
  const shutdown = useRef<() => Promise<void>>(null)
  const [ending, setEnding] = useState(false)
  const end = useMutation(api.rooms.end)
  if (hostKey === undefined) return <p role="status">Checking host access…</p>
  if (!hostKey)
    return <Notice>Sign in with the account that created this service.</Notice>
  return (
    <section className="host">
      <div className="row host-title">
        <div>
          <p className="status">Hosting</p>
          {room.churchName && (
            <p className="church-name">
              <bdi>{room.churchName}</bdi>
            </p>
          )}
          <h1>{room.title}</h1>
        </div>
        {confirm ? (
          <div className="actions">
            <button
              className="outline"
              disabled={ending}
              onClick={() => setConfirm(false)}
            >
              Cancel
            </button>
            <button
              className="danger"
              disabled={ending}
              onClick={async () => {
                setEnding(true)
                setError("")
                try {
                  await shutdown.current?.()
                } catch {
                  setEnding(false)
                  setError(
                    "A final caption could not be sent. Cancel to type it again, or confirm to end without it."
                  )
                  return
                }
                try {
                  await end({ code, hostKey })
                } catch (err) {
                  setEnding(false)
                  setError(
                    serviceError(
                      err,
                      "Could not end service. Please try again."
                    )
                  )
                }
              }}
            >
              {ending ? "Sending final captions…" : "End for everyone"}
            </button>
          </div>
        ) : (
          <button className="outline" onClick={() => setConfirm(true)}>
            End service
          </button>
        )}
      </div>
      {ending && (
        <p role="status">
          Keep this tab open. Listeners can finish queued translations after the
          service ends.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="host-grid" inert={ending}>
        <Publisher
          study={!!room.guide}
          attendance={room.attendance}
          shutdownRef={shutdown}
          code={code}
          hostKey={hostKey}
          captions={room.captions}
        />
        <Share code={code} />
      </div>
    </section>
  )
}

function Share({ code }: { code: string }) {
  const url = window.location.origin + "/listen/" + code
  const local = ["127.0.0.1", "localhost"].includes(window.location.hostname)
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle")
  return (
    <aside className="card share">
      <h2>Service code</h2>
      <strong>{code}</strong>
      <QRCodeSVG
        value={url}
        size={164}
        marginSize={3}
        fgColor="#153e33"
        title="Scan to join the service"
      />
      <button
        className="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            setState("copied")
            setTimeout(() => setState("idle"), 2000)
          } catch {
            setState("manual")
          }
        }}
      >
        {state === "copied" ? (
          <>
            <Check size={17} />
            Copied
          </>
        ) : (
          <>
            <Copy size={17} />
            Copy listener link
          </>
        )}
      </button>
      {state === "manual" && (
        <input
          aria-label="Listener link"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
      )}
      <a className="text-link" href={url} target="_blank" rel="noreferrer">
        Open listener view
        <ExternalLink size={15} />
      </a>
      {local && (
        <p className="muted">
          Local preview. Open the link on this computer. Phones need a shared
          site address.
        </p>
      )}
    </aside>
  )
}
