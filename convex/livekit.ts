"use node"

import {
  AccessToken,
  TrackSource,
  RoomServiceClient,
  ServerError,
} from "livekit-server-sdk"
import { v } from "convex/values"
import { internal } from "./_generated/api"
import { action, env, internalAction } from "./_generated/server"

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

export const interpret = action({
  args: { code: v.string(), key: v.string(), id: v.string() },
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
      throw Error("Live audio unavailable.")
    const { stream, seconds } = await ctx.runMutation(
      internal.handoff.authorize,
      args
    )
    const token = new AccessToken(key, secret, {
      identity: args.id,
      ttl: Math.min(10, seconds),
    })
    token.addGrant({
      roomJoin: true,
      room: stream,
      canPublish: true,
      canSubscribe: false,
      canPublishData: false,
      canPublishSources: [TrackSource.MICROPHONE],
    })
    return { url, token: await token.toJwt(), seconds }
  },
})

export const removeInterpreter = internalAction({
  args: { stream: v.string(), id: v.string(), attempt: v.number() },
  returns: v.null(),
  handler: async (ctx, { stream, id, attempt }) => {
    const {
      LIVEKIT_URL: url,
      LIVEKIT_API_KEY: key,
      LIVEKIT_API_SECRET: secret,
    } = env
    if (!url || !key || !secret) return null
    try {
      await new RoomServiceClient(
        url.replace(/^wss:/, "https:"),
        key,
        secret
      ).removeParticipant(stream, id, {
        revokeTokenTs: BigInt(Math.floor(Date.now() / 1000) + 1),
      })
    } catch (error) {
      if (
        attempt >= 3 &&
        !(error instanceof ServerError && error.status === 404)
      )
        throw Error("Interpreter removal failed")
    }
    // Repeat after the short join token expires to cover a late join racing revocation.
    if (attempt < 3)
      await ctx.scheduler.runAfter(
        [1000, 3000, 7000][attempt],
        internal.livekit.removeInterpreter,
        { stream, id, attempt: attempt + 1 }
      )
    return null
  },
})
