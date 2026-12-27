"use client"

import { useState } from "react"
import { useMutation } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { serviceError, type Language } from "@/lib/service"

export function SermonActions({
  guideId,
  title,
  writing,
  lang = "en",
}: {
  guideId: Id<"guides">
  title: string
  writing?: string
  lang?: Language
}) {
  const t = {
    en: {
      rename: "Rename",
      remove: "Delete",
      label: "Sermon name",
      cancel: "Cancel",
      saving: "Working…",
      save: "Save name",
      confirm: "Delete permanently",
      warning: `Delete “${title}”? This permanently removes the guide, transcript and your private note from AmenLingo. Shared links will stop working.`,
      error: "Couldn’t update the sermon. Please try again.",
    },
    fr: {
      rename: "Renommer",
      remove: "Supprimer",
      label: "Titre de la prédication",
      cancel: "Annuler",
      saving: "En cours…",
      save: "Enregistrer",
      confirm: "Supprimer définitivement",
      warning: `Supprimer « ${title} » ? Le guide, la transcription et votre note privée seront définitivement supprimés d’AmenLingo. Les liens partagés ne fonctionneront plus.`,
      error: "Impossible de modifier la prédication. Réessayez.",
    },
    es: {
      rename: "Renombrar",
      remove: "Eliminar",
      label: "Título del sermón",
      cancel: "Cancelar",
      saving: "Guardando…",
      save: "Guardar",
      confirm: "Eliminar definitivamente",
      warning: `¿Eliminar «${title}»? Se eliminarán de forma permanente la guía, la transcripción y tu nota privada de AmenLingo. Los enlaces compartidos dejarán de funcionar.`,
      error: "No se pudo actualizar el sermón. Inténtalo de nuevo.",
    },
  }[lang]
  const rename = useMutation(api.rooms.renameSermon)
  const remove = useMutation(api.rooms.deleteSermon)
  const [mode, setMode] = useState<"rename" | "delete" | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  if (!mode)
    return (
      <div className="actions">
        {writing === "pending" && <span role="status">Writing study…</span>}
        {writing === "partial" && <RetryStudy guideId={guideId} />}
        <button className="text-link" onClick={() => setMode("rename")}>
          {t.rename}
        </button>
        <button
          className="text-link remove-sermon"
          onClick={() => setMode("delete")}
        >
          {t.remove}
        </button>
      </div>
    )
  return (
    <form
      className="sermon-edit"
      onSubmit={async (event) => {
        event.preventDefault()
        const value = String(
          new FormData(event.currentTarget).get("title") ?? ""
        ).trim()
        setBusy(true)
        setError("")
        try {
          if (mode === "rename") await rename({ guideId, title: value })
          else await remove({ guideId })
          setMode(null)
        } catch (err) {
          setError(serviceError(err, t.error))
        } finally {
          setBusy(false)
        }
      }}
    >
      {mode === "rename" ? (
        <label>
          {t.label}
          <input
            required
            name="title"
            defaultValue={title}
            maxLength={80}
            disabled={busy}
          />
        </label>
      ) : (
        <p>{t.warning} </p>
      )}
      <div className="actions">
        <button
          disabled={busy}
          type="button"
          className="outline"
          onClick={() => {
            setMode(null)
            setError("")
          }}
        >
          {t.cancel}
        </button>
        <button
          className={mode === "rename" ? "primary" : "danger"}
          disabled={busy}
        >
          {busy ? t.saving : mode === "rename" ? t.save : t.confirm}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

function RetryStudy({ guideId }: { guideId: Id<"guides"> }) {
  const retry = useMutation(api.rooms.retryStudy)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function retryMissingLanguages() {
    setBusy(true)
    setError("")
    try {
      await retry({ guideId })
    } catch (err) {
      setError(
        serviceError(err, "Couldn’t restart the study. Please try again.")
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        className="text-link"
        disabled={busy}
        onClick={retryMissingLanguages}
      >
        Retry study
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  )
}
