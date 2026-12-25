import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { api } from "@/convex/_generated/api"
import {
  defaults,
  editions,
  serviceReferences,
  referenceHint,
} from "@/lib/scripture"
import { languages, serviceError } from "@/lib/service"

export function ScriptureSettings({
  code,
  hostKey,
}: {
  code: string
  hostKey: string
}) {
  const room = useQuery(api.rooms.watch, { code })
  const edit = useMutation(api.rooms.editReference)
  const [remove, select] = useState("")
  const [replacement, change] = useState("")
  async function update(value: string) {
    setBusy(true)
    try {
      await edit({
        code,
        hostKey,
        remove: remove || undefined,
        replacement: value,
      })
      select("")
      change("")
      setMessage("Scripture history updated.")
    } catch (error) {
      setMessage(serviceError(error, "Unable to update Scripture."))
    } finally {
      setBusy(false)
    }
  }
  const save = useMutation(api.rooms.setScripture)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  if (!room) return null
  const latest = serviceReferences(room).at(-1)
  const hint = referenceHint(room)
  if (room.referenceRevision === undefined)
    return (
      <div className="scripture-settings">
        {hint && <p role="status">{hint}</p>}
        <p role="status">
          {latest
            ? "Latest Scripture · " + latest
            : "Scripture detection is running in the browser."}
        </p>
        <small>
          Update the Convex backend to enable shared history and host controls.
        </small>
      </div>
    )
  const settings = room.scripture ?? { ...defaults, pin: "" }
  return (
    <>
      {hint && (
        <p role="status" className="hint">
          {hint}
        </p>
      )}
      <details className="scripture-settings">
        <summary>
          Scripture{" "}
          {settings.pin
            ? " · Pinned " + settings.pin
            : latest
              ? " · " + latest
              : "and Bible versions"}
        </summary>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void update(replacement.trim())
          }}
        >
          <label>
            Service history
            <select
              value={remove}
              onChange={(event) => {
                select(event.target.value)
                change(event.target.value)
                setMessage("")
              }}
            >
              <option value="">Add a passage</option>
              {room.earlierReferences
                ?.slice()
                .reverse()
                .map((name) => (
                  <option key={name}>{name}</option>
                ))}
            </select>
          </label>
          <label>
            Reference
            <input
              required
              maxLength={80}
              value={replacement}
              placeholder="John 3:16"
              onChange={(event) => change(event.target.value)}
            />
          </label>
          <button disabled={busy || !replacement.trim()}>
            {remove ? "Correct" : "Add"}
          </button>
          {remove && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void update("")}
            >
              Dismiss
            </button>
          )}
        </form>
        {message && <p role="status">{message}</p>}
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
        </form>
      </details>
    </>
  )
}
