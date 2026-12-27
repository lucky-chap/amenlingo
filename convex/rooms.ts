import { start } from "@convex-dev/workflow"
import { searchable } from "../lib/companion"
import { retainTranslation } from "./transcript"
import type { Doc } from "./_generated/dataModel"
import { preparedTitles } from "../lib/sermon-titles"
import { translateTurn, workersConfigured } from "./providers"
import { HOUR } from "@convex-dev/rate-limiter"
import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import {
  env,
  internalAction,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server"
import { editionFor, parsePin, label, scan, settleMs } from "../lib/scripture"
import { sample } from "../lib/study"
import { parseGlossary } from "../lib/glossary"
import {
  earlierGuide,
  language,
  publicRoom,
  textFields,
  scriptureSettings,
  titleTranslations,
} from "./schema"
import {
  activeRoom,
  findRoom,
  host,
  limiter,
  liveKitConfigured,
  captureTime,
  speechDeadline,
} from "./access"
import { revoke } from "./handoff"
import { addSegment, removeSegment } from "./audio"

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

function studyNamespace() {
  const name = env.SERMON_NAMESPACE
  return env.SUPERMEMORY_API_KEY && name && /^[a-zA-Z0-9_-]{3,64}$/.test(name)
    ? name
    : undefined
}
export const settings = query({
  args: {},
  returns: v.object({
    partnerStudy: v.optional(v.boolean()),
    speech: v.boolean(),
    livekit: v.boolean(),
    translation: v.boolean(),
    titleTranslation: v.optional(v.boolean()),
  }),
  handler: () => ({
    ...(studyNamespace() && { partnerStudy: true }),
    speech: !!env.ASSEMBLYAI_API_KEY,
    livekit: liveKitConfigured(),
    translation: workersConfigured(),
    titleTranslation: workersConfigured(),
  }),
})

export const create = mutation({
  args: {
    title: v.string(),
    glossary: v.optional(v.string()),
    translateTitle: v.optional(v.boolean()),
    study: v.optional(v.boolean()),
    partnerStudy: v.optional(v.boolean()),
    frenchPilot: v.optional(v.boolean()),
  },
  returns: v.object(host),
  handler: async (ctx, { title, glossary, frenchPilot, translateTitle }) => {
    const namespace = studyNamespace()
    try {
      parseGlossary(glossary)
    } catch (error) {
      throw new ConvexError((error as Error).message)
    }
    title = title.trim()
    if (!title || title.length > 80)
      throw new ConvexError("Use a title of 1 to 80 characters.")
    if (!(await limiter.limit(ctx, "create")).ok) {
      throw new ConvexError("Too many new services. Try again in a minute.")
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const bytes = crypto.getRandomValues(new Uint8Array(6))
      const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join(
        ""
      )
      if (await findRoom(ctx, code)) continue
      const hostKey = crypto.randomUUID()
      const id = await ctx.db.insert("rooms", {
        title,
        code,
        hostKey,
        ended: false,
        ...(glossary && { glossary }),
        ...(namespace && { studyNamespace: namespace }),
        publishGuide: true,
        retainTranscript: true,
        guide: [],
        attendance: true,
        ...(frenchPilot && { frenchPilot: true }),
        captions: [],
      })
      if (translateTitle && workersConfigured() && !preparedTitles(title)) {
        await ctx.scheduler.runAfter(0, internal.rooms.translateServiceTitle, {
          id,
          title,
        })
      }
      await ctx.scheduler.runAfter(6 * HOUR, internal.rooms.expire, { id })
      return { code, hostKey }
    }
    throw new ConvexError("Could not assign a code. Please try again.")
  },
})

export const translateServiceTitle = internalAction({
  args: { id: v.id("rooms"), title: v.string() },
  returns: v.null(),
  handler: async (ctx, { id, title }) => {
    const titles: { fr?: string; es?: string } = {}
    await Promise.all(
      (["fr", "es"] as const).map(async (lang) => {
        try {
          const value = await translateTurn(title, lang)
          if (value.length <= 180 && !/[\r\n]/.test(value)) titles[lang] = value
        } catch {
          // A missing language falls back to the original title.
        }
      })
    )
    if (titles.fr || titles.es)
      await ctx.runMutation(internal.rooms.saveServiceTitle, { id, titles })
    return null
  },
})
export const saveServiceTitle = internalMutation({
  args: { id: v.id("rooms"), titles: titleTranslations },
  returns: v.null(),
  handler: async (ctx, { id, titles }) => {
    const room = await ctx.db.get(id)
    if (!room) return null
    await ctx.db.patch(id, { titles })
    // A short service can end before both translations arrive.
    if (room.guideId) await ctx.db.patch(room.guideId, { titles })
    return null
  },
})
export const watch = query({
  args: { code: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      ...publicRoom,
      partner: v.optional(
        v.object({
          code: v.string(),
          status: v.string(),
          related: v.array(earlierGuide),
          ask: v.boolean(),
        })
      ),
      serviceDate: v.optional(v.number()),
    })
  ),
  handler: async (ctx, { code }) => {
    if (code.length !== 6) return null
    const room = await findRoom(ctx, code)
    if (!room) return null
    const { title, ended, captions } = room
    return {
      title,
      ...(room.titles && { titles: room.titles }),
      ended,
      captions,
      ...(room.guideId && { guideId: room.guideId }),
      ...(ended &&
        room.studyNamespace && {
          partner: {
            code,
            status: room.archiveStatus ?? "pending",
            related: room.related ?? [],
            ask: workersConfigured(),
          },
        }),
      ...(room.teachings && ended && { teachings: room.teachings }),
      ...(room.frenchPilot && { frenchPilot: true }),
      ...(room.attendance && { attendance: true }),
      ...(room.guide && {
        guide: ended ? room.guide : [],
        ...(ended && { serviceDate: room._creationTime }),
      }),
      // Zero means detection is active but there have been no edits or hits yet.
      referenceRevision: room.referenceRevision ?? 0,
      ...(room.earlierReferences && {
        earlierReferences: room.earlierReferences,
        referenceTurns: room.referenceTurns,
      }),
      ...(room.scripture ? { scripture: room.scripture } : {}),
      ...(room.liveAudio &&
        !ended &&
        room.handoff?.stream === room.liveAudio &&
        room.handoff.phase === "live" &&
        room.handoff.deadline > Date.now() && {
          frenchInterpreter: room.handoff.id,
        }),
      ...(room.liveAudio && !ended ? { liveAudio: room.liveAudio } : {}),
    }
  },
})

export const setScripture = mutation({
  args: { ...host, scripture: scriptureSettings },
  returns: v.null(),
  handler: async (ctx, { code, hostKey, scripture }) => {
    const room = await activeRoom(ctx, code, hostKey)
    for (const lang of ["en", "fr", "es"] as const) {
      if (editionFor(lang, scripture[lang]) !== scripture[lang])
        throw new ConvexError("Choose a listed Bible version.")
    }
    const pin = scripture.pin.trim()
    const passage = pin.length <= 80 ? parsePin(pin) : undefined
    if (pin && !passage)
      throw new ConvexError("Enter a reference like John 3:16 or Mark 4:35-41.")
    await ctx.db.patch(room._id, {
      ...record(room, passage ? [label(passage, "en")] : [], 0),
      ...(passage
        ? { referenceCursor: { context: label(passage, "en") } }
        : {}),
      scripture: { ...scripture, pin: passage ? label(passage, "en") : "" },
    })
    return null
  },
})

type History = {
  earlierReferences?: string[]
  referenceTurns?: number[]
  referenceRevision?: number
}
function record(room: History, names: string[], turn: number, remove?: string) {
  const history = new Map(
    (room.earlierReferences ?? []).map((name, i) => [
      name,
      room.referenceTurns?.[i] ?? 0,
    ])
  )
  if (remove) history.delete(remove)
  for (const name of names) {
    history.delete(name)
    history.set(name, turn)
  }
  // Keep the room document bounded even under continuous manual additions.
  const entries = [...history].slice(-4096)
  return {
    earlierReferences: entries.map(([name]) => name),
    referenceTurns: entries.map(([, seq]) => seq),
    referenceRevision: (room.referenceRevision ?? 0) + 1,
  }
}
export const editReference = mutation({
  args: { ...host, remove: v.optional(v.string()), replacement: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, hostKey, remove, replacement }) => {
    const room = await activeRoom(ctx, code, hostKey)
    const p = replacement.length <= 80 ? parsePin(replacement) : undefined
    if (
      (replacement && !p) ||
      (!p && !remove) ||
      (remove && !room.earlierReferences?.includes(remove))
    )
      throw new ConvexError("Check the reference and try again.")
    const name = p ? label(p, "en") : ""
    const current = room.earlierReferences?.at(-1)
    const pinned = room.scripture && room.scripture.pin === remove
    await ctx.db.patch("rooms", room._id, {
      ...record(room, name ? [name] : [], 0, remove),
      ...(pinned ? { scripture: { ...room.scripture!, pin: name } } : {}),
      ...(!remove || remove === current
        ? { referenceCursor: name ? { context: name } : {} }
        : {}),
    })
    return null
  },
})

export const settleReference = internalMutation({
  args: { id: v.id("rooms"), sequence: v.number() },
  returns: v.null(),
  handler: async (ctx, { id, sequence }) => {
    const room = await ctx.db.get("rooms", id)
    if (
      !room?.referenceCursor?.tail ||
      room.captions.at(-1)?.sequence !== sequence
    )
      return null
    const { found, cursor } = scan("", room.referenceCursor)
    if (found.length)
      await ctx.db.patch("rooms", id, {
        referenceCursor: cursor,
        ...record(
          room,
          found.map((p) => label(p, "en")),
          sequence
        ),
      })
    return null
  },
})

export const publish = mutation({
  args: {
    ...host,
    ...textFields,
    turnId: v.optional(v.string()),
    capturedAt: v.optional(v.number()),
    browserTranslated: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (
    ctx,
    { code, hostKey, en, fr, es, turnId, capturedAt, browserTranslated }
  ) => {
    const room = await activeRoom(ctx, code, hostKey)
    if (!en.trim() || [en, fr, es].some((text) => text && text.length > 600)) {
      throw new ConvexError(
        "Include English and keep each caption within 600 characters."
      )
    }
    if (turnId !== undefined) {
      if (!/^[a-zA-Z0-9:_-]{1,128}$/.test(turnId))
        throw new ConvexError("Invalid turn.")
      const previous = await ctx.db
        .query("turns")
        .withIndex("by_room_turn", (q) =>
          q.eq("roomId", room._id).eq("turnId", turnId)
        )
        .unique()
      if (previous) return null
      await ctx.db.insert("turns", { roomId: room._id, turnId })
    }
    if (!(await limiter.limit(ctx, "publish", { key: room._id })).ok) {
      throw new ConvexError(
        "Captions are arriving too quickly. Please try again."
      )
    }
    const sequence = (room.captions.at(-1)?.sequence ?? 0) + 1
    const caption = {
      sequence,
      en: en.trim(),
      fr: fr?.trim() || undefined,
      es: es?.trim() || undefined,
    }
    if (room.retainTranscript)
      await ctx.db.insert("transcript", {
        ...caption,
        roomId: room._id,
        published: false,
        search: searchable(caption),
      })
    const { found, cursor } = scan(caption.en, room.referenceCursor, true)
    if (cursor.tail && scan("", cursor).found.length)
      await ctx.scheduler.runAfter(settleMs, internal.rooms.settleReference, {
        id: room._id,
        sequence,
      })
    await ctx.db.patch("rooms", room._id, {
      ...(room.guide && { guide: sample(room.guide, caption) }),
      referenceCursor: cursor,
      ...(found.length
        ? record(
            room,
            found.map((p) => label(p, "en")),
            sequence
          )
        : {}),
      captions: [...room.captions.slice(-23), caption],
    })
    const automatic = workersConfigured() && !browserTranslated
    const needed = (["fr", "es"] as const).filter((lang) =>
      caption[lang] ? !!env.ASSEMBLYAI_API_KEY : automatic
    )
    const enabled =
      needed.length > 0 &&
      (await speechDeadline(ctx, room)) > Date.now() &&
      (await limiter.limit(ctx, "translatedTurns")).ok
    for (const lang of ["fr", "es"] as const) {
      const queued = enabled && needed.includes(lang)
      const id = await addSegment(ctx, {
        roomId: room._id,
        lang,
        sequence,
        capturedAt: captureTime(capturedAt),
        status: queued ? "queued" : "unavailable",
        attempts: 0,
      })
      if (queued) {
        await ctx.scheduler.runAfter(0, internal.speech.generate, { id })
        await ctx.scheduler.runAfter(40_000, internal.audio.timeout, { id })
      }
    }
    return null
  },
})

async function publishGuide(ctx: MutationCtx, room: Doc<"rooms">) {
  if (!room.publishGuide || room.guideId) return
  const guideId = await ctx.db.insert("guides", {
    title: room.title,
    titles: room.titles,
    date: room._creationTime,
    ...(room.retainTranscript && {
      transcriptRoom: room._id,
      lineCount: room.captions.at(-1)?.sequence ?? 0,
    }),
    guide: room.guide ?? [],
    teachings: room.teachings,
    scripture: room.scripture,
    earlierReferences: room.earlierReferences ?? [],
    studyNamespace: room.studyNamespace,
    archiveStatus: room.studyNamespace ? "pending" : "unavailable",
  })
  await ctx.db.patch(room._id, { guideId })
  await ctx.scheduler.runAfter(0, internal.study.indexLegacy, {})
  if (room.retainTranscript && room.captions.length)
    await ctx.scheduler.runAfter(0, internal.study.indexTranscript, {
      guideId,
      after: 0,
    })
  if (
    workersConfigured() &&
    room.guide?.length &&
    (await limiter.limit(ctx, "writing")).ok
  ) {
    await ctx.db.patch(guideId, { writing: "pending" })
    await start(ctx, internal.study.prepareGuide, { guideId })
  }
  if (
    room.studyNamespace &&
    room.studyNamespace === studyNamespace() &&
    room.guide?.length &&
    (await limiter.limit(ctx, "studies")).ok
  ) {
    await ctx.scheduler.runAfter(
      workersConfigured() && room.captions.some((c) => !c.fr || !c.es)
        ? 42000
        : 0,
      internal.study.archive,
      {
        id: guideId,
        roomId: room._id,
      }
    )
  } else if (room.studyNamespace) {
    await ctx.db.patch(guideId, { archiveStatus: "unavailable" })
    await ctx.db.patch(room._id, { archiveStatus: "unavailable" })
  }
}
export const end = mutation({
  args: host,
  returns: v.null(),
  handler: async (ctx, { code, hostKey }) => {
    const room = await activeRoom(ctx, code, hostKey)
    await revoke(ctx, room)
    await ctx.db.patch("rooms", room._id, { ended: true })
    await publishGuide(ctx, room)
    return null
  },
})

export const expire = internalMutation({
  args: { id: v.id("rooms") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const expiring = await ctx.db.get("rooms", id)
    if (expiring) {
      if (!expiring.ended) await publishGuide(ctx, expiring)
      await revoke(ctx, expiring)
      await limiter.reset(ctx, "invites", { key: id })
      for (const name of [
        "attendance",
        "publish",
        "token",
        "original",
        "liveJoin",
      ] as const)
        await limiter.reset(ctx, name, { key: id })
      await ctx.db.delete("rooms", id)
    }
    const clips = await ctx.db
      .query("segments")
      .withIndex("by_channel", (q) => q.eq("roomId", id))
      .take(50)
    for (const clip of clips) await removeSegment(ctx, clip)
    const turns = await ctx.db
      .query("turns")
      .withIndex("by_room_turn", (q) => q.eq("roomId", id))
      .take(250)
    for (const turn of turns) await ctx.db.delete("turns", turn._id)
    const listeners = await ctx.db
      .query("listeners")
      .withIndex("by_tab", (q) => q.eq("roomId", id))
      .take(250)
    for (const tab of listeners) await ctx.db.delete("listeners", tab._id)
    if (listeners.length === 250 || clips.length === 50 || turns.length === 250)
      await ctx.scheduler.runAfter(0, internal.rooms.expire, { id })
    return null
  },
})

// Repair a failed translation without duplicating the English line or replaying
// the other language. A fresh slot isolates the retry from the old watchdog.
export const repair = mutation({
  args: {
    ...host,
    sequence: v.number(),
    lang: v.union(v.literal("fr"), v.literal("es")),
    text: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { code, hostKey, sequence, lang, text }) => {
    const room = await activeRoom(ctx, code, hostKey)
    const line = room.captions.at(-1)
    if (!line || line.sequence !== sequence || line[lang])
      throw new ConvexError("The caption changed. Check Last sent.")
    if (!text.trim() || text.length > 600)
      throw new ConvexError("Enter a translation of up to 600 characters.")
    const old = await ctx.db
      .query("segments")
      .withIndex("by_channel", (q) =>
        q.eq("roomId", room._id).eq("lang", lang).eq("sequence", sequence)
      )
      .unique()
    if (!old || old.status !== "failed")
      throw new ConvexError("This caption is no longer available for retry.")
    const queued =
      !!env.ASSEMBLYAI_API_KEY &&
      (room.speechUntil ?? 0) > Date.now() &&
      (await limiter.limit(ctx, "translatedTurns")).ok
    await ctx.db.patch("rooms", room._id, {
      ...(room.teachings && {
        teachings: room.teachings.map((c) =>
          c.sequence === sequence ? { ...c, [lang]: text.trim() } : c
        ),
      }),
      ...(room.guide && {
        guide: room.guide.map((c) =>
          c.sequence === sequence ? { ...c, [lang]: text.trim() } : c
        ),
      }),
      captions: [
        ...room.captions.slice(0, -1),
        { ...line, [lang]: text.trim() },
      ],
    })
    await retainTranslation(ctx, room._id, sequence, lang, text.trim())
    await removeSegment(ctx, old)
    const id = await addSegment(ctx, {
      roomId: room._id,
      sequence,
      lang,
      capturedAt: old.capturedAt,
      attempts: 0,
      status: queued ? "queued" : "unavailable",
    })
    if (queued) {
      await ctx.scheduler.runAfter(0, internal.speech.generate, { id })
      await ctx.scheduler.runAfter(40000, internal.audio.timeout, { id })
    }
    return null
  },
})

// One anonymous heartbeat per listening tab. Avoid writing to the shared room.
export const heartbeat = mutation({
  args: { code: v.string(), lang: language, tab: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, lang, tab }) => {
    if (code.length !== 6 || !/^[a-f0-9-]{36}$/.test(tab)) return null
    const room = await findRoom(ctx, code)
    if (!room?.attendance || room.ended) return null
    const roomId = room._id
    if (!(await limiter.limit(ctx, "attendance", { key: roomId })).ok)
      return null
    const previous = await ctx.db
      .query("listeners")
      .withIndex("by_tab", (q) => q.eq("roomId", roomId).eq("tab", tab))
      .unique()
    const seen = Date.now()
    if (previous) await ctx.db.patch("listeners", previous._id, { lang, seen })
    else await ctx.db.insert("listeners", { roomId, lang, tab, seen })
    const stale = await ctx.db
      .query("listeners")
      .withIndex("by_seen", (q) =>
        q.eq("roomId", roomId).lt("seen", seen - 60000)
      )
      .take(5)
    for (const row of stale) await ctx.db.delete("listeners", row._id)
    return null
  },
})

export const dashboard = query({
  args: { ...host, refresh: v.number() },
  returns: v.union(
    v.null(),
    v.object({
      en: v.number(),
      fr: v.number(),
      es: v.number(),
      glossary: v.string(),
      limited: v.boolean(),
    })
  ),
  handler: async (ctx, { code, hostKey }) => {
    const room = await findRoom(ctx, code)
    if (!room || room.hostKey !== hostKey || room.ended) return null
    const rows = await ctx.db
      .query("listeners")
      .withIndex("by_seen", (q) =>
        q.eq("roomId", room._id).gte("seen", Date.now() - 60000)
      )
      .order("desc")
      .take(501)
    const counts = { en: 0, fr: 0, es: 0 }
    for (const row of rows.slice(0, 500)) counts[row.lang]++
    return {
      ...counts,
      limited: rows.length > 500,
      glossary: room.glossary ?? "",
    }
  },
})

export const teaching = mutation({
  args: { ...host, sequence: v.number(), include: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { code, hostKey, sequence, include }) => {
    const room = await activeRoom(ctx, code, hostKey)
    if (!room.guide) throw new ConvexError("Study guide is off.")
    const teachings = (room.teachings ?? []).filter(
      (c) => c.sequence !== sequence
    )
    if (include) {
      const line = room.captions.find((c) => c.sequence === sequence)
      if (!line) throw new ConvexError("Choose a recent caption.")
      if (teachings.length >= 5)
        throw new ConvexError("Choose up to five key teachings.")
      teachings.push(line)
    }
    await ctx.db.patch("rooms", room._id, {
      teachings: teachings.sort((a, b) => a.sequence - b.sequence),
    })
    return null
  },
})

export const selections = query({
  args: host,
  returns: v.array(v.object({ sequence: v.number(), en: v.string() })),
  handler: async (ctx, { code, hostKey }) => {
    const room = await findRoom(ctx, code)
    if (!room || room.hostKey !== hostKey) return []
    return (room.teachings ?? []).map(({ sequence, en }) => ({ sequence, en }))
  },
})
