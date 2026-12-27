/// <reference types="vite/client" />
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { convexTest } from "convex-test"
import workflow from "@convex-dev/workflow/test"
import rateLimiter from "@convex-dev/rate-limiter/test"
import { TokenVerifier } from "livekit-server-sdk"
import { api, internal } from "../convex/_generated/api"
import schema from "../convex/schema"

const modules = import.meta.glob("../convex/**/*.ts")
const { invite, redeem, control, update, status } = api.handoff
const secret = "local-interpreter-fixture-".repeat(2)
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv("LIVEKIT_URL", "wss://test.invalid")
  vi.stubEnv("LIVEKIT_API_KEY", "test")
  vi.stubEnv("LIVEKIT_API_SECRET", secret)
  vi.stubEnv("ASSEMBLYAI_API_KEY", "fixture")
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

async function setup(frenchPilot = true) {
  const backend = convexTest(schema, modules)
  rateLimiter.register(backend)
  workflow.register(backend)
  const t = backend.withIdentity({
    client_id: "client_test_app",
    subject: "host",
  })
  await t.mutation(api.rooms.saveChurch, { name: "Test Church" })
  const host = await t.mutation(api.rooms.create, {
    title: "Pilot",
    frenchPilot,
  })
  const { streamId } = await t.mutation(internal.speech.reserve, host)
  const code = host.code
  await t.mutation(api.audio.setLive, { ...host, streamId, active: true })
  const join = async () => {
    const secret = await t.mutation(invite, host)
    const { id, key } = await t.mutation(redeem, { code, secret })
    return { id, key, code }
  }
  return {
    t,
    host,
    streamId,
    join,
    code,
    watch: () => t.query(api.rooms.watch, { code }),
  }
}
test("private invitations are opt-in, single-use and never appear in the public room", async () => {
  const disabled = await setup(false)
  await expect(disabled.t.mutation(invite, disabled.host)).rejects.toThrow()
  const { t, host, code, watch } = await setup()
  await expect(t.mutation(invite, { code, hostKey: "other" })).rejects.toThrow()
  const secret = await t.mutation(invite, host)
  await expect(
    t.mutation(redeem, { code, secret: "a".repeat(36) })
  ).rejects.toThrow()
  const { key, id } = await t.mutation(redeem, { code, secret })
  await expect(t.mutation(redeem, { code, secret })).rejects.toThrow()
  expect(await t.query(status, { code, credential: "other" })).toBeNull()
  const json = JSON.stringify(await watch())
  for (const value of [key, id, secret, host.hostKey])
    expect(json).not.toContain(value)
})
test("host request, consent and publication must occur in order, with mic-only permissions", async () => {
  const { t, host, join, watch, streamId } = await setup()
  const s = await join()
  const request = { ...host, id: s.id, request: true }
  await expect(t.mutation(control, request)).rejects.toThrow()
  await expect(t.mutation(update, { ...s, event: "live" })).rejects.toThrow()
  await t.mutation(update, { ...s, event: "ready" })
  await expect(t.action(api.livekit.interpret, s)).rejects.toThrow()
  await expect(
    t.mutation(control, { ...request, hostKey: s.key })
  ).rejects.toThrow()
  await t.mutation(control, request)
  await expect(
    t.action(api.livekit.interpret, { ...s, key: "wrong" })
  ).rejects.toThrow()
  const ticket = await t.action(api.livekit.interpret, s)
  const claims = await new TokenVerifier("test", secret).verify(ticket.token)
  expect(claims.sub).toBe(s.id)
  expect(claims.video).toMatchObject({
    room: streamId,
    canPublish: true,
    canPublishSources: ["microphone"],
    canSubscribe: false,
    canPublishData: false,
  })
  await expect(t.action(api.livekit.interpret, s)).rejects.toThrow()
  expect((await watch())?.frenchInterpreter).toBeUndefined()
  await t.mutation(update, { ...s, event: "live" })
  expect((await watch())?.frenchInterpreter).toBe(s.id)
  await t.mutation(control, { ...request, request: false })
  expect((await watch())?.frenchInterpreter).toBeUndefined()
  const next = await join()
  await expect(t.mutation(update, { ...s, event: "beat" })).rejects.toThrow()
  await expect(
    t.mutation(control, { ...request, request: false })
  ).rejects.toThrow()
  expect(
    await t.query(status, { code: host.code, credential: next.key })
  ).toMatchObject({ phase: "joined" })
})
test("a request cannot be extended indefinitely by heartbeat", async () => {
  const { t, join, host } = await setup()
  const s = await join()
  await t.mutation(update, { ...s, event: "ready" })
  await t.mutation(control, { ...host, id: s.id, request: true })
  for (let i = 0; i < 4; i++) {
    vi.advanceTimersByTime(3000)
    await t.mutation(update, { ...s, event: "beat" })
  }
  vi.advanceTimersByTime(3100)
  await expect(t.action(api.livekit.interpret, s)).rejects.toThrow()
})
test.each(["pause", "end", "stop", "timeout"])(
  "%s invalidates a live assignment",
  async (reason) => {
    const { t, host, streamId, join, watch } = await setup()
    const s = await join()
    await t.mutation(update, { ...s, event: "ready" })
    await t.mutation(control, { ...host, id: s.id, request: true })
    await t.mutation(internal.handoff.authorize, s)
    await t.mutation(update, { ...s, event: "live" })
    if (reason === "pause")
      await t.mutation(api.audio.setLive, { ...host, streamId, active: false })
    if (reason === "end") await t.mutation(api.rooms.end, host)
    if (reason === "stop") await t.mutation(update, { ...s, event: "stop" })
    if (reason === "timeout") {
      vi.advanceTimersByTime(10001)
      await t.finishInProgressScheduledFunctions()
    }
    expect((await watch())?.frenchInterpreter).toBeUndefined()
    await expect(t.mutation(update, { ...s, event: "beat" })).rejects.toThrow()
  }
)

test("invite expires even if no interpreter arrives", async () => {
  const { t, host, code } = await setup()
  const secret = await t.mutation(invite, host)
  vi.advanceTimersByTime(300001)
  await expect(t.mutation(redeem, { code, secret })).rejects.toThrow(
    /no longer available/
  )
})

test("a host can enable the pilot in an existing service without switching the audio", async () => {
  const { t, host, watch, join } = await setup(false)
  await expect(
    t.mutation(api.handoff.enable, { ...host, hostKey: "wrong" })
  ).rejects.toThrow(/host/)
  expect((await watch())?.frenchPilot).toBeUndefined()
  await t.mutation(api.handoff.enable, host)
  expect((await watch())?.frenchPilot).toBe(true)
  expect((await watch())?.frenchInterpreter).toBeUndefined()
  await join()
  await t.mutation(api.rooms.end, host)
  await expect(t.mutation(api.handoff.enable, host)).rejects.toThrow(/ended/)
})
