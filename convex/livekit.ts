"use node"

import { AccessToken, TrackSource } from "livekit-server-sdk"
import { v } from "convex/values"
import { internal } from "./_generated/api"
import { action, env } from "./_generated/server"

// One private media room per microphone session. Listeners cannot publish
// media or data. No room code or host credential is sent to LiveKit.
export const join = action({
  args: {
    code: v.string(),
    streamId: v.string(),
    hostKey: v.optional(v.string()),
  },
  returns: v.object({
    url: v.string(),
    token: v.string(),
    seconds: v.number(),
  }),
  handler: async (
    ctx,
    args
  ): Promise<{ url: string; token: string; seconds: number }> => {
    const {
      LIVEKIT_URL: url,
      LIVEKIT_API_KEY: key,
      LIVEKIT_API_SECRET: secret,
    } = env
    if (!url?.startsWith("wss://") || !key || !secret)
      throw new Error("Live audio unavailable.")
    const { publish, seconds } = await ctx.runMutation(
      internal.audio.authorizeLive,
      args
    )
    const token = new AccessToken(key, secret, {
      identity: publish ? "pastor" : crypto.randomUUID(),
      ttl: Math.min(seconds, 60),
    })
    token.addGrant({
      roomJoin: true,
      room: args.streamId,
      canPublish: publish,
      canSubscribe: !publish,
      canPublishData: publish,
      ...(publish ? { canPublishSources: [TrackSource.MICROPHONE] } : {}),
    })
    return { url, token: await token.toJwt(), seconds }
  },
})
