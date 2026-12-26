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
            const glossary = String(data.get("glossary") ?? "").trim()
            const { code, hostKey } = await create({
              title,
              ...(glossary && { glossary }),
              ...(data.has("partnerStudy") && { partnerStudy: true }),
              ...(data.has("study") && { study: true }),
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
        <details>
          <summary>Translation glossary</summary>
          <label>
            English | French | Spanish
            <textarea
              name="glossary"
              maxLength={5000}
              rows={4}
              placeholder="Holy Spirit | Saint-Esprit | Espíritu Santo"
            />
          </label>
          <p className="muted">
            One row per term, up to 30. Applies to automatic translations in
            this service. Review wording with a fluent speaker.
          </p>
        </details>
        <label className="study-option">
          <input type="checkbox" name="study" /> Create a study guide
          <span className="muted">
            Keep up to 16 excerpts and five selected teachings until room
            expiry. Anyone with the link can read and download highlights after
            you end the service. Get consent first.
          </span>
        </label>
        {settings && (
          <label className="study-option">
            <input
              name="partnerStudy"
              type="checkbox"
              disabled={!settings.partnerStudy}
            />{" "}
            Create a connected study guide
            <span className="muted">
              {!settings.partnerStudy &&
                "Check SUPERMEMORY_API_KEY and SERMON_NAMESPACE in Convex. "}
              Includes the standard guide. After the service, look for Earlier
              sermons · Supermemory and Ask AI. With consent, store English
              excerpts and the title in a shared Supermemory archive beyond room
              expiry. Future listeners can see matching excerpts. Groq can
              answer questions using these guides when enabled.
            </span>
          </label>
        )}
        <button
          className="primary"
          disabled={busy || !settings || !isWebSocketConnected}
        >
          {busy
            ? "Creating…"
            : settings && isWebSocketConnected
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
