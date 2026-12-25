import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

export const textFields = {
  en: v.string(),
  fr: v.optional(v.string()),
  es: v.optional(v.string()),
}

export const scriptureSettings = v.object({
  pin: v.string(),
  en: v.string(),
  fr: v.string(),
  es: v.string(),
})
export const publicRoom = {
  referenceRevision: v.optional(v.number()),
  referenceTurns: v.optional(v.array(v.number())),
  earlierReferences: v.optional(v.array(v.string())),
  scripture: v.optional(scriptureSettings),
  title: v.string(),
  ended: v.boolean(),
  liveAudio: v.optional(v.string()),
  captions: v.array(v.object({ sequence: v.number(), ...textFields })),
}

export const language = v.union(
  v.literal("en"),
  v.literal("fr"),
  v.literal("es")
)
export const status = v.union(
  v.literal("queued"),
  v.literal("generating"),
  v.literal("ready"),
  v.literal("unavailable"),
  v.literal("failed")
)
export const translationFailure = v.union(
  v.literal("limit"),
  v.literal("access"),
  v.literal("model"),
  v.literal("busy"),
  v.literal("other")
)
export const metadata = {
  translationFailure: v.optional(translationFailure),
  sequence: v.number(),
  capturedAt: v.number(),
  status,
}

export default defineSchema({
  rooms: defineTable({
    ...publicRoom,
    referenceCursor: v.optional(
      v.object({
        context: v.optional(v.string()),
        tail: v.optional(v.string()),
      })
    ),
    code: v.string(),
    hostKey: v.string(),
    speechUntil: v.optional(v.number()),
    streamId: v.optional(v.string()),
    lastChunk: v.optional(v.number()),
    originalSequence: v.optional(v.number()),
  }).index("by_code", ["code"]),
  // Outlive the 24-caption window, without retaining any sermon text.
  turns: defineTable({ roomId: v.id("rooms"), turnId: v.string() }).index(
    "by_room_turn",
    ["roomId", "turnId"]
  ),
  segments: defineTable({
    ...metadata,
    roomId: v.id("rooms"),
    lang: language,
    file: v.optional(v.id("_storage")),
    parts: v.optional(v.array(v.id("_storage"))),
    inlineMp3: v.optional(v.bytes()),
    translatedAt: v.optional(v.number()),
    playableAt: v.optional(v.number()),
    attempts: v.number(),
  }).index("by_channel", ["roomId", "lang", "sequence"]),
})
