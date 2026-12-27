import { retainTranslation } from "./transcript"
import { revoke } from "./handoff"
import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc } from "./_generated/dataModel"
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"
import { language, metadata, translationFailure, textFields } from "./schema"
import { openHostRoom, captureTime, findRoom, host, limiter } from "./access"
import { bytesPerSecond, wav } from "../lib/pcm"
import { introBytes } from "../lib/speech-stream"

const segment = { id: v.id("segments") }

export async function addSegment(
  ctx: MutationCtx,
  row: Omit<Doc<"segments">, "_id" | "_creationTime">
) {
  const id = await ctx.db.insert("segments", row)
  if (row.lang === "en")
    await ctx.scheduler.runAfter(120_000, internal.audio.expire, { id })
  return id
}

export async function removeSegment(ctx: MutationCtx, clip: Doc<"segments">) {
  for (const part of clip.parts ?? []) await ctx.storage.delete(part)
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

export const clearTranslations = internalMutation({
  args: { roomId: v.id("rooms") },
  returns: v.null(),
  handler: async (ctx, { roomId }) => {
    const room = await ctx.db.get("rooms", roomId)
    if (!room?.ended) return null
    // Limit file deletes even with multipart WAV delivery.
    const batch = await ctx.db
      .query("segments")
      .withIndex("by_channel", (q) => q.eq("roomId", roomId).gt("lang", "en"))
      .take(16)
    for (const clip of batch) await removeSegment(ctx, clip)
    if (batch.length === 16)
      await ctx.scheduler.runAfter(0, internal.audio.clearTranslations, {
        roomId,
      })
    return null
  },
})

export const channel = query({
  args: { code: v.string(), lang: language, after: v.optional(v.number()) },
  returns: v.array(
    v.object({
      ...metadata,
      parts: v.optional(v.array(v.union(v.string(), v.null()))),
      inlineMp3: v.optional(v.bytes()),
      publishedAt: v.optional(v.number()),
      translatedAt: v.optional(v.number()),
      playableAt: v.optional(v.number()),
      url: v.union(v.string(), v.null()),
    })
  ),
  handler: async (ctx, { code, lang, after }) => {
    const room = await findRoom(ctx, code)
    if (!room) return []
    const clips = await ctx.db
      .query("segments")
      .withIndex("by_channel", (q) =>
        q
          .eq("roomId", room._id)
          .eq("lang", lang)
          .gt("sequence", after ?? 0)
      )
      .order(after === undefined ? "desc" : "asc")
      .take(24)
    if (after === undefined) clips.reverse()
    const latest = clips.at(-1)?.sequence
    return Promise.all(
      clips.map(
        async ({
          file,
          parts,
          inlineMp3,
          translationFailure: failure,
          sequence,
          capturedAt,
          status,
          _creationTime,
          translatedAt,
          playableAt,
        }) => ({
          ...(failure ? { translationFailure: failure } : {}),
          // Never retransmit a history of audio with each channel update.
          ...(inlineMp3 && (sequence === latest || status === "generating")
            ? { inlineMp3 }
            : {}),
          parts: parts
            ? await Promise.all(parts.map((part) => ctx.storage.getUrl(part)))
            : undefined,
          publishedAt: _creationTime,
          translatedAt,
          playableAt,
          sequence,
          capturedAt,
          status,
          url: file ? await ctx.storage.getUrl(file) : null,
        })
      )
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

// A delayed translation can outlive the 24-caption live window.
async function sourceLine(ctx: QueryCtx, room: Doc<"rooms">, sequence: number) {
  const live = room.captions.find((c) => c.sequence === sequence)
  if (live || !room.retainTranscript) return live
  return await ctx.db
    .query("transcript")
    .withIndex("by_room_sequence", (q) =>
      q.eq("roomId", room._id).eq("sequence", sequence)
    )
    .unique()
}

// Fetch only the caption being heard, without exposing transcript metadata.
export const playbackCaption = query({
  args: { code: v.string(), lang: language, sequence: v.number() },
  returns: v.union(v.null(), v.object({ sequence: v.number(), ...textFields })),
  handler: async (ctx, { code, lang, sequence }) => {
    const room = await findRoom(ctx, code)
    if (!room || lang === "en") return null
    const segment = await ctx.db
      .query("segments")
      .withIndex("by_channel", (q) =>
        q.eq("roomId", room._id).eq("lang", lang).eq("sequence", sequence)
      )
      .unique()
    if (!segment) return null
    const line = await sourceLine(ctx, room, sequence)
    if (!line) return null
    const { en, fr, es } = line
    return { sequence, en, fr, es }
  },
})

export const timeout = internalMutation({
  args: segment,
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const clip = await ctx.db.get("segments", id)
    if (clip?.repairUntil && clip.repairUntil > Date.now()) return null
    if (
      clip?.status === "generating" &&
      !clip.repairUntil &&
      clip.lang !== "en" &&
      clip.attempts === 1 &&
      !clip.translatedAt &&
      !clip.parts &&
      !clip.inlineMp3
    ) {
      const room = await ctx.db.get("rooms", clip.roomId)
      const line = room && (await sourceLine(ctx, room, clip.sequence))
      if (
        room &&
        line &&
        (room.speechUntil ?? 0) > Date.now() + 5000 &&
        !line[clip.lang]
      ) {
        await repairLater(ctx, clip)
        return null
      }
    }
    if (clip && (clip.status === "queued" || clip.status === "generating"))
      await ctx.db.patch("segments", id, {
        status: "failed",
        inlineMp3: undefined,
      })
    return null
  },
})

async function repairLater(ctx: MutationCtx, clip: Doc<"segments">) {
  const id = clip._id
  await ctx.db.patch("segments", id, {
    status: "queued",
    repairUntil: Date.now() + 45_000,
  })
  await ctx.scheduler.runAfter(5000, internal.speech.generate, { id })
  await ctx.scheduler.runAfter(45_000, internal.audio.timeout, { id })
}

// Claim exactly once, including when two scheduled actions race.
export const claim = internalMutation({
  args: segment,
  returns: v.union(
    v.null(),
    v.object({
      lang: v.union(v.literal("fr"), v.literal("es")),
      en: v.string(),
      text: v.optional(v.string()),
      glossary: v.optional(v.string()),
      attempt: v.number(),
    })
  ),
  handler: async (ctx, { id }) => {
    const clip = await ctx.db.get("segments", id)
    if (!clip || clip.status !== "queued" || clip.lang === "en") return null
    const room = await ctx.db.get("rooms", clip.roomId)
    const line = room && (await sourceLine(ctx, room, clip.sequence))
    if (
      !room ||
      // End closes intake. Already accepted turns keep their original timeout.
      !line ||
      (room.speechUntil ?? 0) <= Date.now() ||
      Date.now() > (clip.repairUntil ?? clip._creationTime + 35000)
    ) {
      await ctx.db.patch("segments", id, { status: "failed" })
      return null
    }
    const attempt = clip.attempts + 1
    await ctx.db.patch("segments", id, {
      status: "generating",
      attempts: attempt,
    })
    return {
      ...(room.glossary && { glossary: room.glossary }),
      lang: clip.lang,
      en: line.en,
      text: line[clip.lang],
      attempt,
    }
  },
})

export const translated = internalMutation({
  args: { ...segment, text: v.string(), attempt: v.optional(v.number()) },
  returns: v.boolean(),
  handler: async (ctx, { id, text, attempt = 1 }) => {
    const clip = await ctx.db.get("segments", id)
    if (
      !clip ||
      clip.status !== "generating" ||
      clip.lang === "en" ||
      clip.attempts !== attempt
    )
      return false
    const room = await ctx.db.get("rooms", clip.roomId)
    if (room?.retainTranscript)
      await retainTranslation(ctx, room._id, clip.sequence, clip.lang, text)
    if (
      !room ||
      (room.speechUntil ?? 0) <= Date.now() ||
      (!room.retainTranscript &&
        !room.captions.some((c) => c.sequence === clip.sequence))
    ) {
      await ctx.db.patch("segments", id, { status: "failed" })
      return false
    }
    await ctx.db.patch("segments", id, { translatedAt: Date.now() })
    const translate = (lines: Doc<"rooms">["captions"]) =>
      lines.map((c) =>
        c.sequence === clip.sequence ? { ...c, [clip.lang]: text } : c
      )
    const highlights = {
      ...(room.teachings && { teachings: translate(room.teachings) }),
      ...(room.guide && { guide: translate(room.guide) }),
    }
    await ctx.db.patch("rooms", room._id, {
      ...highlights,
      captions: translate(room.captions),
    })
    // Publication may have won the race with the last translation.
    if (room.guideId && (await ctx.db.get("guides", room.guideId)))
      await ctx.db.patch("guides", room.guideId, highlights)
    return true
  },
})

// A single small prefix goes straight to current listeners on the subscription.
// The complete MP3 replaces it and remains independently decodable.
export const preview = internalMutation({
  args: { ...segment, attempt: v.number(), intro: v.bytes() },
  returns: v.boolean(),
  handler: async (ctx, { id, attempt, intro }) => {
    const clip = await ctx.db.get("segments", id)
    if (
      !clip ||
      clip.lang === "en" ||
      clip.status !== "generating" ||
      clip.attempts !== attempt ||
      clip.inlineMp3 ||
      clip.parts ||
      intro.byteLength !== introBytes
    )
      return false
    const room = await ctx.db.get("rooms", clip.roomId)
    if (!room || (room.speechUntil ?? 0) <= Date.now()) return false
    await ctx.db.patch("segments", id, {
      inlineMp3: intro,
      playableAt: Date.now(),
    })
    return true
  },
})

// Keep one ordered turn per language. Only the active attempt can append.
export const append = internalMutation({
  args: { ...segment, attempt: v.number(), index: v.number(), pcm: v.bytes() },
  returns: v.boolean(),
  handler: async (ctx, { id, attempt, index, pcm }) => {
    const clip = await ctx.db.get("segments", id)
    if (
      !clip ||
      clip.lang === "en" ||
      clip.inlineMp3 ||
      clip.status !== "generating" ||
      clip.attempts !== attempt
    )
      return false
    const parts = clip.parts ?? []
    if (
      index !== parts.length ||
      index >= 44 ||
      pcm.byteLength !== (index === 0 ? 1 : 3) * bytesPerSecond
    )
      return false
    const room = await ctx.db.get("rooms", clip.roomId)
    if (!room || (room.speechUntil ?? 0) <= Date.now()) return false
    const file = await ctx.storage.store(wav(pcm))
    await ctx.db.patch("segments", id, {
      parts: [...parts, file],
      playableAt: clip.playableAt ?? Date.now(),
    })
    return true
  },
})

export const complete = internalMutation({
  args: {
    ...segment,
    attempt: v.number(),
    audio: v.optional(v.bytes()),
    mp3: v.optional(v.boolean()),
    failure: v.optional(translationFailure),
    retry: v.optional(v.boolean()),
    disabled: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (
    ctx,
    { id, attempt, audio, mp3, retry, disabled, failure }
  ) => {
    const clip = await ctx.db.get("segments", id)
    if (!clip || clip.status !== "generating" || clip.attempts !== attempt)
      return null
    const room = await ctx.db.get("rooms", clip.roomId)
    if (room && (room.speechUntil ?? 0) > Date.now() && audio) {
      const file = await ctx.storage.store(
        mp3 ? new Blob([audio], { type: "audio/mpeg" }) : wav(audio)
      )
      await ctx.db.patch("segments", id, {
        file,
        inlineMp3: mp3 && audio.byteLength <= introBytes ? audio : undefined,
        status: "ready",
        playableAt: clip.playableAt ?? Date.now(),
      })
    } else if (
      retry &&
      !clip.inlineMp3 &&
      !clip.parts?.length &&
      room &&
      (room.speechUntil ?? 0) > Date.now() &&
      attempt < 2
    ) {
      if (failure) await repairLater(ctx, clip)
      else {
        await ctx.db.patch("segments", id, { status: "queued" })
        await ctx.scheduler.runAfter(1500, internal.speech.generate, { id })
      }
    } else
      await ctx.db.patch("segments", id, {
        inlineMp3: undefined,
        translationFailure: failure,
        status: disabled ? "unavailable" : "failed",
      })
    return null
  },
})

export const authorizeLive = internalMutation({
  args: {
    code: v.string(),
    streamId: v.string(),
    hostKey: v.optional(v.string()),
  },
  returns: v.object({ publish: v.boolean(), seconds: v.number() }),
  handler: async (ctx, { code, streamId, hostKey }) => {
    const publish = hostKey !== undefined
    const room = publish
      ? await openHostRoom(ctx, code, hostKey)
      : await findRoom(ctx, code)
    const seconds = Math.floor(((room?.speechUntil ?? 0) - Date.now()) / 1000)
    if (
      !room ||
      room.ended ||
      seconds < 1 ||
      room.streamId !== streamId ||
      (!publish && room.liveAudio !== streamId)
    )
      throw new ConvexError("Live audio unavailable.")
    if (!(await limiter.limit(ctx, "liveJoin", { key: room._id })).ok)
      throw new ConvexError("Live audio busy.")
    return { publish, seconds }
  },
})

export const setLive = mutation({
  args: { ...host, streamId: v.string(), active: v.boolean() },
  returns: v.boolean(),
  handler: async (ctx, { code, hostKey, streamId, active }) => {
    const room = await openHostRoom(ctx, code, hostKey)
    if (
      !room ||
      room.streamId !== streamId ||
      (active && (room.speechUntil ?? 0) <= Date.now())
    )
      return false
    if (!active) await revoke(ctx, room)
    await ctx.db.patch("rooms", room._id, {
      liveAudio: active ? streamId : undefined,
    })
    return true
  },
})
