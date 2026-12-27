import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc } from "./_generated/dataModel"
import {
  env,
  mutation,
  query,
  internalMutation,
  type MutationCtx,
} from "./_generated/server"
import {
  activeRoom,
  ownsRoom,
  host,
  findRoom,
  limiter,
  liveKitConfigured,
} from "./access"
import { phase } from "./schema"

type Room = Doc<"rooms">
type Assignment = NonNullable<Room["handoff"]>
const session = { code: v.string(), key: v.string(), id: v.string() }
const lease = 10000
const invalid = () =>
  new ConvexError("This interpreter session is no longer available.")
function current(room: Room | null) {
  const h = room?.handoff
  if (
    !room ||
    room.ended ||
    !h ||
    h.stream !== room.liveAudio ||
    h.stream !== room.streamId
  )
    return
  if (
    Math.min(h.deadline, h.requestedUntil ?? Infinity, room.speechUntil ?? 0) <=
    Date.now()
  )
    return
  return h
}
async function schedule(ctx: MutationCtx, room: Room, h: Assignment) {
  await ctx.scheduler.runAt(
    Math.min(h.deadline, h.requestedUntil ?? Infinity, room.speechUntil ?? 0),
    internal.handoff.expire,
    { roomId: room._id, id: h.id }
  )
}
export async function revoke(ctx: MutationCtx, room: Room) {
  const h = room.handoff
  if (!h) return
  await ctx.db.patch("rooms", room._id, { handoff: undefined })
  if (h.phase === "publishing" || h.phase === "live")
    await ctx.scheduler.runAfter(0, internal.livekit.removeInterpreter, {
      stream: h.stream,
      id: h.id,
      attempt: 0,
    })
}

export const expire = internalMutation({
  args: { roomId: v.id("rooms"), id: v.string() },
  returns: v.null(),
  handler: async (ctx, { roomId, id }) => {
    const room = await ctx.db.get("rooms", roomId)
    if (!room || room.handoff?.id !== id) return null
    if (current(room)) await schedule(ctx, room, room.handoff)
    else await revoke(ctx, room)
    return null
  },
})

async function digest(value: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  )
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("")
}
export const invite = mutation({
  args: host,
  returns: v.string(),
  handler: async (ctx, { code, hostKey }) => {
    const room = await activeRoom(ctx, code, hostKey)
    if (
      !room.frenchPilot ||
      !room.liveAudio ||
      room.streamId !== room.liveAudio ||
      (room.speechUntil ?? 0) <= Date.now()
    )
      throw invalid()
    if (current(room))
      throw new ConvexError("Cancel the current invitation or session first.")
    if (!(await limiter.limit(ctx, "invites", { key: room._id })).ok)
      throw new ConvexError("Wait a minute before inviting again.")
    await revoke(ctx, room)
    const secret = crypto.randomUUID()
    const handoff: Assignment = {
      stream: room.liveAudio,
      id: "fr-" + crypto.randomUUID(),
      phase: "invited",
      invite: await digest(secret),
      deadline: Date.now() + 300000,
    }
    await ctx.db.patch("rooms", room._id, { handoff })
    await schedule(ctx, room, handoff)
    return secret
  },
})
export const redeem = mutation({
  args: { code: v.string(), secret: v.string() },
  returns: v.object({ id: v.string(), key: v.string(), stream: v.string() }),
  handler: async (ctx, { code, secret }) => {
    const room = await findRoom(ctx, code)
    const h = current(room)
    if (
      !room ||
      !h ||
      h.phase !== "invited" ||
      secret.length !== 36 ||
      h.invite !== (await digest(secret))
    )
      throw invalid()
    const key = crypto.randomUUID()
    const handoff: Assignment = {
      stream: h.stream,
      id: h.id,
      key,
      phase: "joined",
      deadline: Date.now() + lease,
    }
    await ctx.db.patch("rooms", room._id, { handoff })
    await schedule(ctx, room, handoff)
    return { id: h.id, key, stream: h.stream }
  },
})

export const status = query({
  args: { code: v.string(), credential: v.string() },
  returns: v.union(v.null(), v.object({ phase, id: v.string() })),
  handler: async (ctx, { code, credential }) => {
    const room = await findRoom(ctx, code)
    const h = current(room)
    if (
      !h ||
      !credential ||
      (credential !== h.key &&
        (!room || !(await ownsRoom(ctx, room, credential))))
    )
      return null
    return { id: h.id, phase: h.phase }
  },
})

export const control = mutation({
  args: { ...host, id: v.string(), request: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { code, hostKey, id, request }) => {
    const room = await activeRoom(ctx, code, hostKey)
    if (room.handoff?.id !== id) throw invalid()
    if (!request) await revoke(ctx, room)
    else {
      const h = current(room)
      if (!h || h.phase !== "ready") throw invalid()
      await ctx.db.patch("rooms", room._id, {
        handoff: {
          ...h,
          phase: "requested",
          requestedUntil: Date.now() + 15000,
        },
      })
    }
    return null
  },
})

export const update = mutation({
  args: {
    ...session,
    event: v.union(
      v.literal("beat"),
      v.literal("ready"),
      v.literal("live"),
      v.literal("stop")
    ),
  },
  returns: v.null(),
  handler: async (ctx, { code, key, id, event }) => {
    const room = await findRoom(ctx, code)
    const h = current(room)
    if (!room || !h || h.key !== key || id !== h.id) throw invalid()
    if (event === "stop") {
      await revoke(ctx, room)
      return null
    }
    if (event === "ready" && h.phase !== "joined") throw invalid()
    if (event === "live" && h.phase !== "publishing") throw invalid()
    const next: Assignment = {
      ...h,
      phase: event === "beat" ? h.phase : event,
      deadline: Date.now() + lease,
    }
    if (event === "live") delete next.requestedUntil
    await ctx.db.patch("rooms", room._id, { handoff: next })
    return null
  },
})

export const authorize = internalMutation({
  args: session,
  returns: v.object({ stream: v.string(), seconds: v.number() }),
  handler: async (ctx, { code, key, id }) => {
    const room = await findRoom(ctx, code)
    const h = current(room)
    if (!room || !h || h.key !== key || h.id !== id || h.phase !== "requested")
      throw invalid()
    const seconds = Math.floor(((room.speechUntil ?? 0) - Date.now()) / 1000)
    if (seconds < 1) throw invalid()
    await ctx.db.patch("rooms", room._id, {
      handoff: { ...h, phase: "publishing" },
    })
    return { stream: h.stream, seconds }
  },
})

export const enable = mutation({
  args: host,
  returns: v.null(),
  handler: async (ctx, { code, hostKey }) => {
    const room = await activeRoom(ctx, code, hostKey)
    if (!liveKitConfigured() || !env.ASSEMBLYAI_API_KEY)
      throw new ConvexError(
        "Configure LiveKit and AssemblyAI before enabling handoff."
      )
    if (!room.frenchPilot)
      await ctx.db.patch("rooms", room._id, { frenchPilot: true })
    return null
  },
})
