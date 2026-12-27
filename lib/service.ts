import type { Doc } from "../convex/_generated/dataModel"
import { ConvexError } from "convex/values"
import type { FunctionReturnType } from "convex/server"
import type { api } from "../convex/_generated/api"

type WatchedRoom = NonNullable<FunctionReturnType<typeof api.rooms.watch>>
// Older backends and the offline demo have no Scripture revision.
export type Room = Omit<WatchedRoom, "referenceRevision"> & {
  referenceRevision?: number
}
export type Caption = Doc<"rooms">["captions"][number]
export type Words = Omit<Caption, "sequence">
export type Language = keyof Words

export function serviceError(error: unknown, fallback: string) {
  return error instanceof ConvexError && typeof error.data === "string"
    ? error.data
    : fallback
}

export const languages = { en: "English", fr: "Français", es: "Español" }

export function readerCaptions(captions: Caption[], lang: Language) {
  return captions.flatMap((caption) => {
    const text = caption[lang]?.trim()
    return text ? [{ sequence: caption.sequence, text }] : []
  })
}
