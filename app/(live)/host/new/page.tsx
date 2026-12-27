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
  const profile = useQuery(api.rooms.hostProfile)
  const settings = useQuery(api.rooms.settings)
  const create = useMutation(api.rooms.create)
  const { isWebSocketConnected } = useConvexConnectionState()

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  return (
    <section className="create card">
      <Radio size={30} className="accent" />
      <h1>Host a service</h1>
      <p className="church-name">
        <bdi>{profile?.churchName}</bdi>
      </p>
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
            const { code } = await create({
              title,
              ...(settings?.titleTranslation && { translateTitle: true }),
              ...(glossary && { glossary }),
            })

            router.replace("/host/" + code)
          } catch (err) {
            setError(
              serviceError(
                err,
                "Could not start the service. Check your connection."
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
        <p className="muted">
          Cloudflare AI translates English into French and Spanish.
        </p>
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
        <div className="publication">
          <strong>Every service has a public study guide</strong>
          <p>
            Anyone can read the title, full published transcript, available
            translations and Scripture references after the service, even after
            the room expires. Guides stay in the library. When configured,
            Cloudflare translates the title and writes the study and Supermemory
            indexes multilingual passages for future searches. Get permission
            from speakers before starting.
          </p>
        </div>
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
        Resume from your host dashboard on any device. Anyone with the code can
        access captions and translated audio throughout the service and during
        a catch-up period afterward. English fallback clips expire after two
        minutes. The room expires six hours after creation.
      </p>
    </section>
  )
}
