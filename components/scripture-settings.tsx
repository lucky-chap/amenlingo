import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { api } from "@/convex/_generated/api"
import { defaults, editions } from "@/lib/scripture"
import { languages, serviceError } from "@/lib/service"

export function ScriptureSettings({
  code,
  hostKey,
}: {
  code: string
  hostKey: string
}) {
  const room = useQuery(api.rooms.watch, { code })
  const save = useMutation(api.rooms.setScripture)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  if (!room) return null
  const settings = room.scripture ?? { ...defaults, pin: "" }
  return (
    <details className="scripture-settings">
      <summary>
        Scripture{" "}
        {settings.pin ? " · Pinned " + settings.pin : "and Bible versions"}
      </summary>
      <form
        key={JSON.stringify(settings)}
        onChange={() => setMessage("")}
        onSubmit={async (event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const field = (name: string) => String(data.get(name) ?? "")
          setBusy(true)
          try {
            await save({
              code,
              hostKey,
              scripture: {
                pin: field("pin"),
                en: field("en"),
                fr: field("fr"),
                es: field("es"),
              },
            })
            setMessage("Scripture settings saved.")
          } catch (error) {
            setMessage(
              serviceError(error, "Could not save Scripture settings.")
            )
          } finally {
            setBusy(false)
          }
        }}
      >
        <label>
          Pin a passage for everyone
          <input
            name="pin"
            maxLength={80}
            defaultValue={settings.pin}
            placeholder="John 3:16 or Mark 4:35-41"
          />
        </label>
        <p className="muted">
          Clear the reference and save to unpin. Listeners can override these
          service defaults.
        </p>
        {(["en", "fr", "es"] as const).map((lang) => (
          <label key={lang}>
            {languages[lang]}
            <select name={lang} defaultValue={settings[lang]}>
              {Object.entries(editions[lang]).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button disabled={busy}>Save Scripture settings</button>
        {message && <p role="status">{message}</p>}
      </form>
    </details>
  )
}
