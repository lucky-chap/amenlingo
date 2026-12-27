import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter"
import { ConvexError, v } from "convex/values"
import { components } from "./_generated/api"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { env } from "./_generated/server"
import type { Doc } from "./_generated/dataModel"

export function liveKitConfigured() {
  return !!(
    env.LIVEKIT_URL?.startsWith("wss://") &&
    env.LIVEKIT_API_KEY &&
    env.LIVEKIT_API_SECRET
  )
}

export const limiter = new RateLimiter(components.rateLimiter, {
  writing: { kind: "token bucket", rate: 12, period: HOUR, capacity: 3 },
  studies: { kind: "token bucket", rate: 12, period: HOUR, capacity: 3 },
  questions: { kind: "token bucket", rate: 12, period: HOUR, capacity: 3 },
  totalQuestions: { kind: "token bucket", rate: 40, period: HOUR, capacity: 5 },
  create: { kind: "token bucket", rate: 60, period: HOUR, capacity: 12 },
  invites: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 10 },
  attendance: {
    kind: "token bucket",
    rate: 1800,
    period: MINUTE,
    capacity: 550,
  },
  publish: { kind: "token bucket", rate: 90, period: MINUTE, capacity: 10 },
  token: { kind: "token bucket", rate: 4, period: MINUTE, capacity: 4 },
  totalTokens: { kind: "token bucket", rate: 30, period: HOUR, capacity: 8 },
  liveJoin: { kind: "token bucket", rate: 120, period: MINUTE, capacity: 120 },
  original: { kind: "token bucket", rate: 65, period: MINUTE, capacity: 8 },
  translatedTurns: {
    kind: "token bucket",
    rate: 90,
    period: MINUTE,
    capacity: 12,
  },
})
export const host = { code: v.string(), hostKey: v.string() }

export function findRoom(ctx: QueryCtx, code: string) {
  return ctx.db
    .query("rooms")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique()
}

export async function hostIdentity(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity()
  // WorkOS access tokens bind the app via client_id, even without an aud.
  return env.WORKOS_CLIENT_ID && identity?.client_id === env.WORKOS_CLIENT_ID
    ? identity
    : null
}

export async function hostId(ctx: QueryCtx) {
  const identity = await hostIdentity(ctx)
  if (!identity) throw new ConvexError("Sign in to host a service.")
  return identity.subject
}

export async function ownsRoom(ctx: QueryCtx, room: Doc<"rooms">, key: string) {
  return (
    room.hostKey === key &&
    !!room.owner &&
    room.owner === (await hostIdentity(ctx))?.subject
  )
}

export async function openHostRoom(
  ctx: QueryCtx,
  code: string,
  hostKey: string
) {
  const room = await findRoom(ctx, code)
  if (!room || !(await ownsRoom(ctx, room, hostKey))) {
    throw new ConvexError("Only the host can change this service.")
  }
  if (room.ended || Date.now() >= room._creationTime + 6 * HOUR) return null
  return room
}

export async function activeRoom(ctx: QueryCtx, code: string, hostKey: string) {
  const room = await openHostRoom(ctx, code, hostKey)
  if (!room) throw new ConvexError("This service has ended.")
  return room
}

// Reconnecting or stopping and starting the mic cannot renew the budget.
export async function speechDeadline(ctx: MutationCtx, room: Doc<"rooms">) {
  if (room.speechUntil !== undefined) return room.speechUntil
  const speechUntil = Math.min(
    Date.now() + 30 * MINUTE,
    room._creationTime + 6 * HOUR
  )
  await ctx.db.patch("rooms", room._id, { speechUntil })
  return speechUntil
}

export function captureTime(at?: number) {
  const now = Date.now()
  return at && Math.abs(at - now) < 60_000 ? at : now
}

// A missing setting uses the default. An unknown church has no library.
export function demosVisible(church: Doc<"churches"> | null) {
  return !!church && church.showDemos !== false
}

export function findChurch(ctx: QueryCtx, owner: string) {
  return ctx.db
    .query("churches")
    .withIndex("by_owner", (q) => q.eq("owner", owner))
    .unique()
}

// Ignore cached provider excerpts after a guide is deleted, renamed or unlinked.
export async function visibleRelated(
  ctx: QueryCtx,
  guide: Doc<"guides"> | null,
  hits = guide?.related
) {
  if (!guide || !hits?.length) return []
  if (guide.demo) return hits
  if (!guide.churchId) return []
  const valid = []
  for (const hit of hits.slice(0, 3)) {
    const source = await ctx.db
      .query("guides")
      .withIndex("by_church_date", (q) =>
        q.eq("churchId", guide.churchId).eq("date", hit.date)
      )
      .first()
    if (source?.title === hit.title) valid.push(hit)
  }
  return valid
}
