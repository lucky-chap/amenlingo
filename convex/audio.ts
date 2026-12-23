import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc } from "./_generated/dataModel"
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server"
import { language, metadata } from "./schema"
import { openHostRoom, captureTime, findRoom, host, limiter } from "./access"
import { bytesPerSecond, wav } from "../lib/pcm"

const segment = { id: v.id("segments") }

export async function addSegment(
  ctx: MutationCtx,
  row: Omit<Doc<"segments">, "_id" | "_creationTime">
) {
  const id = await ctx.db.insert("segments", row)
  await ctx.scheduler.runAfter(120_000, internal.audio.expire, { id })
  return id
}

export async function removeSegment(ctx: MutationCtx, clip: Doc<"segments">) {
  if (clip.file) await ctx.storage.delete(clip.file)
  await ctx.db.delete("segments", clip._id)
}

export const expire = internalMutation({
  args: segment,
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const clip = await ctx.db.get("segments", id)
    if (clip) await removeSegment(ctx, clip)
    return null
  },
})

export const channel = query({
  args: { code: v.string(), lang: language },
  returns: v.array(
    v.object({ ...metadata, url: v.union(v.string(), v.null()) })
  ),
  handler: async (ctx, { code, lang }) => {
    const room = await findRoom(ctx, code)
    if (!room) return []
    const clips = await ctx.db
      .query("segments")
      .withIndex("by_channel", (q) =>
        q.eq("roomId", room._id).eq("lang", lang).gt("sequence", 0)
      )
      .order("desc")
      .take(24)
    return Promise.all(
      clips.reverse().map(async ({ file, sequence, capturedAt, status }) => ({
        sequence,
        capturedAt,
        status,
        url: file ? await ctx.storage.getUrl(file) : null,
      }))
    )
  },
})

// Accept only bounded PCM. Construct the WAV here so the client cannot supply
// arbitrary files or attach a storage ID from another room.
export const original = mutation({
  args: {
    ...host,
    streamId: v.string(),
    chunk: v.number(),
    pcm: v.bytes(),
    capturedAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { code, hostKey, streamId, chunk, pcm, capturedAt }) => {
    const room = await openHostRoom(ctx, code, hostKey)
    // An authorized clip queued before shutdown can arrive after rooms.end.
    if (!room) return null
    if (room.streamId !== streamId || (room.speechUntil ?? 0) <= Date.now())
      throw new ConvexError("Inactive microphone.")
    if (
      !Number.isSafeInteger(chunk) ||
      chunk < 1 ||
      chunk > 1801 ||
      pcm.byteLength < 3200 ||
      pcm.byteLength > bytesPerSecond ||
      pcm.byteLength % 3200 !== 0
    )
      throw new ConvexError("Invalid microphone chunk.")
    const advance = chunk - (room.lastChunk ?? 0)
    if (advance <= 0) return null
    if (!(await limiter.limit(ctx, "original", { key: room._id })).ok)
      throw new ConvexError("Too many audio uploads.")
    // Preserve holes in the numbering so listeners see any lost chunks.
    const restarted = !!room.originalSequence && !room.lastChunk
    const sequence =
      (room.originalSequence ?? 0) + advance + (restarted ? 1 : 0)
    const file = await ctx.storage.store(wav(pcm))
    await addSegment(ctx, {
      roomId: room._id,
      sequence,
      lang: "en",
      file,
      capturedAt: captureTime(capturedAt),
      status: "ready",
      attempts: 0,
    })
    await ctx.db.patch("rooms", room._id, {
      originalSequence: sequence,
      lastChunk: chunk,
    })
    return null
  },
})

export const timeout = internalMutation({
  args: segment,
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const clip = await ctx.db.get("segments", id)
    if (clip && (clip.status === "queued" || clip.status === "generating"))
      await ctx.db.patch("segments", id, { status: "failed" })
    return null
  },
})

// Claim exactly once, including when two scheduled actions race.
export const claim = internalMutation({
  args: segment,
  returns: v.union(
    v.null(),
    v.object({
      lang: v.union(v.literal("fr"), v.literal("es")),
      en: v.string(),
      text: v.optional(v.string()),
      attempt: v.number(),
    })
  ),
  handler: async (ctx, { id }) => {
    const clip = await ctx.db.get("segments", id)
    if (!clip || clip.status !== "queued" || clip.lang === "en") return null
    const room = await ctx.db.get("rooms", clip.roomId)
    const line = room?.captions.find((c) => c.sequence === clip.sequence)
    if (
      !room ||
      room.ended ||
      !line ||
      (room.speechUntil ?? 0) <= Date.now() ||
      Date.now() - clip._creationTime > 35000
    ) {
      await ctx.db.patch("segments", id, { status: "failed" })
      return null
    }
    const attempt = clip.attempts + 1
    await ctx.db.patch("segments", id, {
      status: "generating",
      attempts: attempt,
    })
    return { lang: clip.lang, en: line.en, text: line[clip.lang], attempt }
  },
})

export const translated = internalMutation({
  args: { ...segment, text: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { id, text }) => {
    const clip = await ctx.db.get("segments", id)
    if (!clip || clip.status !== "generating" || clip.lang === "en")
      return false
    const room = await ctx.db.get("rooms", clip.roomId)
    if (
      !room ||
      room.ended ||
      (room.speechUntil ?? 0) <= Date.now() ||
      !room.captions.some((c) => c.sequence === clip.sequence)
    ) {
      await ctx.db.patch("segments", id, { status: "failed" })
      return false
    }
    await ctx.db.patch("rooms", room._id, {
      captions: room.captions.map((c) =>
        c.sequence === clip.sequence ? { ...c, [clip.lang]: text } : c
      ),
    })
    return true
  },
})

export const complete = internalMutation({
  args: {
    ...segment,
    attempt: v.number(),
    audio: v.optional(v.bytes()),
    retry: v.optional(v.boolean()),
    disabled: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, { id, attempt, audio, retry, disabled }) => {
    const clip = await ctx.db.get("segments", id)
    if (!clip || clip.status !== "generating" || clip.attempts !== attempt)
      return null
    const room = await ctx.db.get("rooms", clip.roomId)
    if (room && !room.ended && audio) {
      const file = await ctx.storage.store(
        new Blob([audio], { type: "audio/wav" })
      )
      await ctx.db.patch("segments", id, { file, status: "ready" })
    } else if (retry && room && !room.ended && attempt < 2) {
      await ctx.db.patch("segments", id, { status: "queued" })
      await ctx.scheduler.runAfter(1500, internal.speech.generate, { id })
    } else
      await ctx.db.patch("segments", id, {
        status: disabled ? "unavailable" : "failed",
      })
    return null
  },
})
