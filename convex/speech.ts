import { revoke } from "./handoff"
import { withTerms } from "../lib/glossary"
import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import {
  action,
  env,
  internalAction,
  internalMutation,
} from "./_generated/server"
import {
  activeRoom,
  host,
  limiter,
  liveKitConfigured,
  speechDeadline,
} from "./access"
import {
  mint,
  ProviderFailure,
  Rejected,
  synthesize,
  translateTurn,
} from "./providers"

const sessionArgs = { ...host, resume: v.optional(v.string()) }

export const reserve = internalMutation({
  args: sessionArgs,
  returns: v.object({ seconds: v.number(), streamId: v.string() }),
  handler: async (ctx, { code, hostKey, resume }) => {
    const room = await activeRoom(ctx, code, hostKey)
    if (!env.ASSEMBLYAI_API_KEY)
      throw new ConvexError("Speech is not configured.")
    const seconds = Math.floor(
      ((await speechDeadline(ctx, room)) - Date.now()) / 1000
    )
    if (seconds < 60)
      throw new ConvexError("Speech time is up. Type captions below.")
    if (
      !(await limiter.limit(ctx, "token", { key: room._id })).ok ||
      !(await limiter.limit(ctx, "totalTokens")).ok
    )
      throw new ConvexError("Microphone restart limit reached.")
    if (resume !== undefined) {
      if (resume !== room.streamId)
        throw new ConvexError("Inactive microphone.")
      return { seconds, streamId: resume }
    }
    await revoke(ctx, room)
    const streamId = crypto.randomUUID()
    await ctx.db.patch("rooms", room._id, {
      streamId,
      lastChunk: 0,
      liveAudio: undefined,
    })
    return { seconds, streamId }
  },
})

export const token = action({
  args: sessionArgs,
  returns: v.object({
    token: v.string(),
    livekit: v.optional(v.boolean()),
    streamId: v.string(),
    seconds: v.number(),
  }),
  handler: async (
    ctx,
    args
  ): Promise<{
    livekit?: boolean
    token: string
    streamId: string
    seconds: number
  }> => {
    const reservation = await ctx.runMutation(internal.speech.reserve, args)
    try {
      const token = await mint(reservation.seconds)
      return {
        ...reservation,
        token,
        livekit: liveKitConfigured(),
      }
    } catch {
      throw new ConvexError(
        "Speech connection unavailable. Try again or type a caption."
      )
    }
  },
})

export const generate = internalAction({
  args: { id: v.id("segments") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const job = await ctx.runMutation(internal.audio.claim, { id })
    if (!job) return null
    const { lang, en, attempt } = job
    let text = job.text
    const multipart = env.TTS_DELIVERY === "multipart"
    let audio: ArrayBuffer | undefined
    let retry = false
    let failure: "limit" | "access" | "model" | "busy" | "other" | undefined
    try {
      if (!text) {
        text = await withTerms(en, lang, job.glossary, (s) =>
          translateTurn(s, lang)
        )
        if (text.length > 1200) throw Error("Translation too long")
        if (
          !(await ctx.runMutation(internal.audio.translated, {
            id,
            text,
            attempt,
          }))
        )
          return null
      }
      if (env.ASSEMBLYAI_API_KEY)
        audio = await synthesize(
          text,
          lang,
          multipart,
          (pcm, index) =>
            ctx.runMutation(internal.audio.append, { id, attempt, index, pcm }),
          (intro) =>
            ctx.runMutation(internal.audio.preview, { id, attempt, intro })
        )
    } catch (error) {
      // Avoid replaying ambiguous audio requests. Translation alone can retry network errors.
      retry = error instanceof Rejected
      if (!text) {
        const status = error instanceof ProviderFailure ? error.status : 0
        retry ||=
          status >= 500 ||
          status === 408 ||
          error instanceof TypeError ||
          (error instanceof Error && error.name === "AbortError")
        failure =
          status === 429
            ? "limit"
            : status === 401 || status === 403
              ? "access"
              : status === 404
                ? "model"
                : status >= 500
                  ? "busy"
                  : "other"
      }
    }
    await ctx.runMutation(internal.audio.complete, {
      id,
      attempt,
      audio,
      mp3: !multipart,
      retry,
      failure,
      disabled: !!text && !env.ASSEMBLYAI_API_KEY,
    })
    return null
  },
})
