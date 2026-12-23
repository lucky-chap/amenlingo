"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, Radio } from "lucide-react"
import { useConvexConnectionState, useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { HostSettings } from "@/components/host-settings"
import { serviceError } from "@/lib/service"

export default function CreateService() {
  const router = useRouter()
  const settings = useQuery(api.rooms.settings)
  const create = useMutation(api.rooms.create)
  const { isWebSocketConnected } = useConvexConnectionState()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  return (
    <section className="create card">
      <Radio size={30} className="accent" />
      <h1>Host a service</h1>
      <p>
        Share a code with your congregation, then speak or type captions in
        English.
      </p>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const title = String(data.get("title"))
          if (!title.trim()) return setError("Give your service a name.")
          setBusy(true)
          try {
            const { code, hostKey } = await create({
              title,
              accessCode: String(data.get("accessCode") ?? ""),
            })
            sessionStorage.setItem("host-" + code, hostKey)
            router.replace("/host/" + code)
          } catch (err) {
            setError(
              serviceError(
                err,
                "Could not start the service. Check your connection and allow tab storage."
              )
            )
            setBusy(false)
          }
        }}
      >
        <HostSettings />
        <label>
          Service name
          <input
            name="title"
            maxLength={80}
            required
            defaultValue="Sunday service"
          />
        </label>
        {settings?.restricted && (
          <label>
            Host access code
            <input
              name="accessCode"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
        )}
        <button
          className="primary"
          disabled={busy || !settings || !isWebSocketConnected}
        >
          {busy
            ? "Creating…"
            : isWebSocketConnected
              ? "Create service"
              : "Connecting…"}{" "}
          <ArrowRight size={18} />
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
      <p className="muted">
        Keep this tab open to stay in control. Anyone with the code can read the
        latest 24 captions and play recent audio. The room expires six hours
        after creation.
      </p>
    </section>
  )
}
