import { HOUR } from "@convex-dev/rate-limiter"
import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import { env, internalMutation, mutation, query } from "./_generated/server"
import { editionFor, parsePin, label, passages } from "../lib/scripture"
import { publicRoom, textFields, scriptureSettings } from "./schema"
import {
  activeRoom,
  findRoom,
  host,
  limiter,
  liveKitConfigured,
  captureTime,
  speechDeadline,
} from "./access"
import { addSegment, removeSegment } from "./audio"

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

export const settings = query({
  args: {},
  returns: v.object({
    restricted: v.boolean(),
    speech: v.boolean(),
    livekit: v.boolean(),
    translation: v.boolean(),
  }),
  handler: () => ({
    restricted: !!env.HOST_ACCESS_CODE,
    speech: !!env.ASSEMBLYAI_API_KEY,
    livekit: liveKitConfigured(),
    translation: !!env.GROQ_API_KEY,
  }),
})

export const create = mutation({
  args: { title: v.string(), accessCode: v.optional(v.string()) },
  returns: v.object(host),
  handler: async (ctx, { title, accessCode }) => {
    if (env.HOST_ACCESS_CODE && accessCode !== env.HOST_ACCESS_CODE)
      throw new ConvexError("Check the host access code.")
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
        captions: [],
      })
      await ctx.scheduler.runAfter(6 * HOUR, internal.rooms.expire, { id })
      return { code, hostKey }
    }
    throw new ConvexError("Could not assign a code. Please try again.")
  },
})

export const watch = query({
  args: { code: v.string() },
  returns: v.union(v.null(), v.object(publicRoom)),
  handler: async (ctx, { code }) => {
    if (code.length !== 6) return null
    const room = await findRoom(ctx, code)
    if (!room) return null
    const { title, ended, captions } = room
    return {
      title,
      ended,
      captions,
      ...(room.earlierReferences && {
        earlierReferences: room.earlierReferences,
      }),
      ...(room.scripture ? { scripture: room.scripture } : {}),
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
      scripture: { ...scripture, pin: passage ? label(passage, "en") : "" },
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
    // Save only canonical references as their source captions leave the window.
    const references = new Set(room.earlierReferences)
    if (room.captions.length === 24) {
      const first = room.captions.slice(0, 4)
      const remaining = new Set(
        passages(first.slice(1), sequence).map((p) => p.id)
      )
      for (const p of passages(first, sequence).reverse()) {
        if (remaining.has(p.id)) continue
        const name = label(p, "en")
        references.delete(name)
        references.add(name)
      }
    }
    await ctx.db.patch("rooms", room._id, {
      ...(references.size && { earlierReferences: [...references].slice(-64) }),
      captions: [...room.captions.slice(-23), caption],
    })
    const automatic = !!env.GROQ_API_KEY && !browserTranslated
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

export const end = mutation({
  args: host,
  returns: v.null(),
  handler: async (ctx, { code, hostKey }) => {
    const room = await activeRoom(ctx, code, hostKey)
    await ctx.db.patch("rooms", room._id, { ended: true })
    return null
  },
})

export const expire = internalMutation({
  args: { id: v.id("rooms") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    if (await ctx.db.get("rooms", id)) {
      for (const name of ["publish", "token", "original", "liveJoin"] as const)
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
    if (clips.length === 50 || turns.length === 250)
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
      captions: [
        ...room.captions.slice(0, -1),
        { ...line, [lang]: text.trim() },
      ],
    })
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
