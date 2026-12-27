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
export const phase = v.union(
  ...(
    ["invited", "joined", "ready", "requested", "publishing", "live"] as const
  ).map((s) => v.literal(s))
)
export const earlierGuide = v.object({
  title: v.string(),
  date: v.number(),
  text: v.string(),
})
export const titleTranslations = v.object({
  fr: v.optional(v.string()),
  es: v.optional(v.string()),
})
export const publicRoom = {
  churchName: v.optional(v.string()),
  titles: v.optional(titleTranslations),
  guideId: v.optional(v.id("guides")),
  frenchPilot: v.optional(v.boolean()),
  frenchInterpreter: v.optional(v.string()),
  teachings: v.optional(
    v.array(v.object({ sequence: v.number(), ...textFields }))
  ),
  guide: v.optional(v.array(v.object({ sequence: v.number(), ...textFields }))),
  attendance: v.optional(v.boolean()),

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
  transcript: defineTable({
    churchId: v.optional(v.id("churches")),
    demo: v.optional(v.boolean()),
    roomId: v.optional(v.id("rooms")),
    sequence: v.number(),
    ...textFields,
    guideId: v.optional(v.id("guides")),
    published: v.boolean(),
    search: v.string(),
  })
    .index("by_room_sequence", ["roomId", "sequence"])
    .index("by_guide_sequence", ["guideId", "sequence"])
    .searchIndex("words", {
      searchField: "search",
      filterFields: ["published", "guideId", "demo", "churchId"],
    }),
  guides: defineTable({
    churchId: v.optional(v.id("churches")),
    churchName: v.optional(v.string()),
    titles: v.optional(titleTranslations),
    demo: v.optional(v.boolean()),
    legacyIndexed: v.optional(v.boolean()),
    transcriptRoom: v.optional(v.id("rooms")),
    lineCount: v.optional(v.number()),
    draft: v.optional(v.object({ notes: v.string(), after: v.number() })),
    writing: v.optional(v.string()),
    anchors: v.optional(
      v.array(v.object({ sequence: v.number(), ...textFields }))
    ),
    topics: v.optional(v.array(v.string())),
    title: v.string(),
    date: v.number(),
    guide: v.array(v.object({ sequence: v.number(), ...textFields })),
    teachings: publicRoom.teachings,
    scripture: publicRoom.scripture,
    earlierReferences: v.array(v.string()),
    studyNamespace: v.optional(v.string()),
    archiveStatus: v.optional(v.string()),
    related: v.optional(v.array(earlierGuide)),
    study: v.optional(
      v.object({
        en: v.optional(v.array(v.string())),
        fr: v.optional(v.array(v.string())),
        es: v.optional(v.array(v.string())),
      })
    ),
  })
    .index("by_church_date", ["churchId", "date"])
    .index("by_date", ["date"])
    .index("by_demo_date", ["demo", "date"])
    .index("by_legacy", ["transcriptRoom", "legacyIndexed"]),
  churches: defineTable({
    showDemos: v.optional(v.boolean()),
    owner: v.string(),
    name: v.string(),
  }).index("by_owner", ["owner"]),
  hostArchives: defineTable({
    owner: v.string(),
    guideId: v.id("guides"),
    title: v.string(),
    date: v.number(),
    note: v.string(),
  })
    .index("by_owner_date", ["owner", "date"])
    .index("by_guide", ["guideId"]),
  rooms: defineTable({
    owner: v.optional(v.string()),
    retainTranscript: v.optional(v.boolean()),
    publishGuide: v.optional(v.boolean()),
    ...publicRoom,
    studyNamespace: v.optional(v.string()),
    related: v.optional(v.array(earlierGuide)),
    archiveStatus: v.optional(v.string()),
    referenceCursor: v.optional(
      v.object({
        context: v.optional(v.string()),
        tail: v.optional(v.string()),
      })
    ),
    handoff: v.optional(
      v.object({
        id: v.string(),
        stream: v.string(),
        phase,
        deadline: v.number(),
        invite: v.optional(v.string()),
        key: v.optional(v.string()),
        requestedUntil: v.optional(v.number()),
      })
    ),
    glossary: v.optional(v.string()),
    code: v.string(),
    hostKey: v.string(),
    speechUntil: v.optional(v.number()),
    streamId: v.optional(v.string()),
    lastChunk: v.optional(v.number()),
    originalSequence: v.optional(v.number()),
  })
    .index("by_code", ["code"])
    .index("by_owner_ended", ["owner", "ended"]),
  // Outlive the 24-caption window, without retaining any sermon text.
  turns: defineTable({ roomId: v.id("rooms"), turnId: v.string() }).index(
    "by_room_turn",
    ["roomId", "turnId"]
  ),
  listeners: defineTable({
    roomId: v.id("rooms"),
    tab: v.string(),
    lang: language,
    seen: v.number(),
  })
    .index("by_tab", ["roomId", "tab"])
    .index("by_seen", ["roomId", "seen"]),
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
    repairUntil: v.optional(v.number()),
  }).index("by_channel", ["roomId", "lang", "sequence"]),
})
