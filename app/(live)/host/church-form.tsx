"use client"

import { useState } from "react"
import { useMutation } from "convex/react"
import { ArrowRight, Church } from "lucide-react"
import { api } from "@/convex/_generated/api"
import { serviceError } from "@/lib/service"

export function ChurchForm({
  initial = "",
  onClose,
}: {
  initial?: string
  onClose?: () => void
}) {
  const [name, setName] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const save = useMutation(api.rooms.saveChurch)
  return (
    <section className="create card">
      <Church className="accent" size={30} aria-hidden="true" />
      <h1>{initial ? "Edit church name" : "What’s your church called?"}</h1>
      <p>
        {initial
          ? "Changes apply to new services. Existing services and guides keep their original name."
          : "Help people know they’ve joined the right service. This name will appear above your live captions and on public study guides."}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          setError("")
          try {
            await save({ name })
            onClose?.()
          } catch (err) {
            setError(
              serviceError(err, "Couldn’t save the name. Please try again.")
            )
          } finally {
            setSaving(false)
          }
        }}
      >
        <label>
          Church name
          <input
            name="church"
            autoComplete="organization"
            placeholder="Grace Community Church"
            required
            maxLength={100}
            value={name}
            disabled={saving}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={saving || !name.trim()}>
          {saving ? "Saving…" : initial ? "Save changes" : "Continue"}
          {!initial && <ArrowRight size={18} />}
        </button>
        {onClose && (
          <button
            type="button"
            className="outline"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </button>
        )}
      </form>
      {!initial && (
        <p className="muted">You can change this later from your dashboard.</p>
      )}
    </section>
  )
}
