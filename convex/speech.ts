import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import {
  action,
  env,
  internalAction,
  internalMutation,
} from "./_generated/server"
import { activeRoom, host, limiter, speechDeadline } from "./access"
import { mint, Rejected, synthesize, translateTurn } from "./providers"

export const reserve = internalMutation({
  args: host,
  returns: v.object({ seconds: v.number(), streamId: v.string() }),
  handler: async (ctx, { code, hostKey }) => {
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
    const streamId = crypto.randomUUID()
    await ctx.db.patch("rooms", room._id, { streamId, lastChunk: 0 })
    return { seconds, streamId }
  },
})

export const token = action({
  args: host,
  returns: v.object({
    token: v.string(),
    streamId: v.string(),
    seconds: v.number(),
  }),
  handler: async (
    ctx,
    args
  ): Promise<{ token: string; streamId: string; seconds: number }> => {
    const reservation = await ctx.runMutation(internal.speech.reserve, args)
    try {
      const token = await mint(reservation.seconds)
      return { ...reservation, token }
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
    let audio: ArrayBuffer | undefined
    let retry = false
    try {
      if (!text) {
        text = await translateTurn(en, lang)
        if (!(await ctx.runMutation(internal.audio.translated, { id, text })))
          return null
      }
      if (env.ASSEMBLYAI_API_KEY) audio = await synthesize(text, lang)
    } catch (error) {
      // Retry only explicitly rejected TTS calls. Ambiguous failures could
      // already have been billed. The translation is committed before TTS.
      retry = !!text && error instanceof Rejected
    }
    await ctx.runMutation(internal.audio.complete, {
      id,
      attempt,
      audio,
      retry,
      disabled: !!text && !env.ASSEMBLYAI_API_KEY,
    })
    return null
  },
})
