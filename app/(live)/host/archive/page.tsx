"use client"

import { SermonActions } from "@/components/sermon-actions"
import Link from "next/link"
import { ArchiveLoading } from "../host-loading"
import { useState } from "react"
import { useMutation, usePaginatedQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"

export default function Archive() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.rooms.archive,
    {},
    { initialNumItems: 12 }
  )
  return (
    <section className="host-overview">
      <div>
        <h1>My archive</h1>
        <p>
          Only you can see your notes. Published guides and transcripts are
          public.
        </p>
      </div>
      {status === "LoadingFirstPage" ? (
        <ArchiveLoading />
      ) : (
        !results.length && (
          <div className="card">
            Services you host with this account will appear here when they end.
          </div>
        )
      )}
      {results.map((record) => (
        <article className="card" key={record._id}>
          <div className="host-heading">
            <div>
              <p className="muted">{new Date(record.date).toLocaleString()}</p>
              <h2>{record.title}</h2>
            </div>
            <Link
              className="text-link"
              href={"/recent/" + record.guideId + "?lang=en"}
            >
              Public guide ↗
            </Link>
          </div>
          <SermonActions guideId={record.guideId} title={record.title} />
          <details>
            <summary>
              {record.note ? "View private note" : "Add a private note"}
            </summary>
            <Note key={record.note} id={record._id} initial={record.note} />
          </details>
        </article>
      ))}
      {status === "CanLoadMore" && (
        <button className="outline" onClick={() => loadMore(12)}>
          Load earlier services
        </button>
      )}
      {status === "LoadingMore" && (
        <ArchiveLoading more message="Loading earlier services…" />
      )}
    </section>
  )
}

function Note({ id, initial }: { id: Id<"hostArchives">; initial: string }) {
  const [note, setNote] = useState(initial)
  const [state, setState] = useState<"idle" | "saving" | "error">("idle")
  const save = useMutation(api.rooms.saveNote)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setState("saving")
        try {
          await save({ id, note })
          setState("idle")
        } catch {
          setState("error")
        }
      }}
    >
      <label>
        Private note
        <textarea
          value={note}
          disabled={state === "saving"}
          maxLength={2000}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <button
        className="outline"
        disabled={note.trim() === initial || state === "saving"}
      >
        {state === "saving" ? "Saving…" : "Save note"}
      </button>
      {state === "error" && (
        <p role="alert">Could not save. Please try again.</p>
      )}
    </form>
  )
}
