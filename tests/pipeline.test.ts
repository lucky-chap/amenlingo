/// <reference types="vite/client" />
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { convexTest } from "convex-test"
import rateLimiter from "@convex-dev/rate-limiter/test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"
import { wav } from "../lib/pcm"

const modules = import.meta.glob("../convex/**/*.ts")
function setup() {
  const t = convexTest(schema, modules)
  rateLimiter.register(t)
  return t
}

const request = vi.fn(async (url: string, init: RequestInit) => {
  const body = JSON.parse(String(init.body))
  if (url === "https://token.assemblyai.com/v1/token")
    return Response.json({ token: "temporary" })
  if (url === "https://api.groq.com/openai/v1/chat/completions")
    return Response.json({
      choices: [
        {
          message: {
            content: body.messages[0].content.includes("french")
              ? "Paix"
              : "Paz",
          },
          finish_reason: "stop",
        },
      ],
    })
  if (url === "https://tts.us.assemblyai.com/v1/speech")
    return new Response(wav(new ArrayBuffer(3200)))
  throw new Error()
})
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv("ASSEMBLYAI_API_KEY", "test-secret")
  vi.stubEnv("GROQ_API_KEY", "test-provider")
  vi.stubGlobal("fetch", request)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  request.mockClear()
})

test("only a live host can mint scoped temporary tokens and the window never renews", async () => {
  const t = setup()
  vi.stubEnv("HOST_ACCESS_CODE", "private")
  await expect(t.mutation(api.rooms.create, { title: "A" })).rejects.toThrow(
    /access code/
  )
  const host = await t.mutation(api.rooms.create, {
    title: "A",
    accessCode: "private",
  })
  await expect(
    t.action(api.speech.token, { ...host, hostKey: "wrong" })
  ).rejects.toThrow(/host/)
  expect(request).not.toHaveBeenCalled()
  const result = await t.action(api.speech.token, host)
  expect(result).toMatchObject({ seconds: 1800, token: "temporary" })
  expect(JSON.parse(String(request.mock.calls[0][1].body))).toMatchObject({
    product: "streaming",
    expires_in_seconds: 15,
    max_session_duration_seconds: 1800,
    access: { tts: { enabled: false }, llm_gateway: { enabled: false } },
  })
  vi.advanceTimersByTime(60000)
  expect((await t.action(api.speech.token, host)).seconds).toBe(1740)
  vi.advanceTimersByTime(29 * 60000)
  await expect(t.action(api.speech.token, host)).rejects.toThrow(/time is up/)
  await t.mutation(api.rooms.publish, { ...host, en: "Welcome" })
  await t.mutation(api.rooms.end, host)
  await expect(t.action(api.speech.token, host)).rejects.toThrow(/ended/)
  expect(request).toHaveBeenCalledTimes(2)
})

test("one automatic translation per language and one stored file per channel, shared across readers", async () => {
  vi.stubEnv("GROQ_MODEL", "selected-model")
  const t = setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  const args = { ...host, turnId: "stream:1", en: "Peace" }
  await t.mutation(api.rooms.publish, args)
  await t.mutation(api.rooms.publish, args)
  vi.advanceTimersByTime(1)
  await t.finishInProgressScheduledFunctions()
  const { code } = host
  expect((await t.query(api.rooms.watch, { code }))?.captions).toEqual([
    { sequence: 1, en: "Peace", fr: "Paix", es: "Paz" },
  ])
  for (const lang of ["fr", "es"] as const) {
    const clips = await t.query(api.audio.channel, { code, lang })
    expect(clips).toMatchObject([
      { sequence: 1, status: "ready", url: expect.any(String) },
    ])
    expect(await t.query(api.audio.channel, { code, lang })).toEqual(clips)
  }
  expect(request).toHaveBeenCalledTimes(4)
  const models = request.mock.calls
    .filter(([url]) => url.includes("api.groq.com"))
    .map(([, init]) => JSON.parse(String(init.body)).model)
  expect(models).toEqual(["selected-model", "selected-model"])
  const voices = request.mock.calls
    .filter(([url]) => url.includes("tts.us"))
    .map(([, init]) => JSON.parse(String(init.body)))
  expect(voices.map((v) => v.language).sort()).toEqual(["french", "spanish"])
  expect(
    voices.every(
      (v) => v.model_id === "assemblyai-tts-1-1" && v.container === "wav"
    )
  ).toBe(true)
  const storage = () => t.run((ctx) => ctx.db.system.query("_storage").take(5))
  expect(await storage()).toHaveLength(2)
  vi.advanceTimersByTime(120001)
  await t.finishInProgressScheduledFunctions()
  expect(await storage()).toHaveLength(0)
  expect(await t.query(api.audio.channel, { code, lang: "es" })).toEqual([])
})

test("late and duplicate actions cannot reorder or regenerate clips", async () => {
  const t = setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  const { code } = host
  for (const turnId of ["a", "b"])
    await t.mutation(api.rooms.publish, {
      ...host,
      en: "Peace",
      fr: "Paix",
      es: "Paz",
      turnId,
    })
  const jobs = await t.run((ctx) =>
    ctx.db.query("segments").withIndex("by_channel").take(4)
  )
  const [first, second] = jobs.filter((j) => j.lang === "fr")
  for (const job of [second, second, first])
    await t.action(internal.speech.generate, { id: job._id })
  expect(request).toHaveBeenCalledTimes(2)
  expect(await t.query(api.audio.channel, { code, lang: "fr" })).toMatchObject([
    { sequence: 1, status: "ready" },
    { sequence: 2, status: "ready" },
  ])
  await t.mutation(api.rooms.end, host)
  await t.action(internal.speech.generate, {
    id: jobs.find((j) => j.lang === "es")!._id,
  })
  expect(request).toHaveBeenCalledTimes(2)
  await t.mutation(internal.rooms.expire, { id: first.roomId })
  expect(await t.query(api.rooms.watch, { code })).toBeNull()
  expect(await t.run((ctx) => ctx.db.system.query("_storage").take(1))).toEqual(
    []
  )
  expect(await t.run((ctx) => ctx.db.query("turns").take(1))).toEqual([])
})

test("explicit overload allows one TTS retry, preserving the translation and stopping on failure", async () => {
  const t = setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  const { code } = host
  await t.mutation(api.rooms.publish, { ...host, en: "Peace" })
  const fr = await t.run(async (ctx) =>
    (await ctx.db.query("segments").take(2)).find((c) => c.lang === "fr")!
  )
  request.mockResolvedValueOnce(
    Response.json({
      choices: [{ message: { content: "Paix" }, finish_reason: "stop" }],
    })
  )
  request.mockResolvedValueOnce(new Response(null, { status: 429 }))
  request.mockResolvedValueOnce(new Response(null, { status: 503 }))
  for (let i = 0; i < 3; i++)
    await t.action(internal.speech.generate, { id: fr._id })
  expect(request).toHaveBeenCalledTimes(3)
  expect(
    request.mock.calls.filter(([url]) => url.includes("groq"))
  ).toHaveLength(1)
  expect((await t.query(api.rooms.watch, { code }))?.captions[0].fr).toBe(
    "Paix"
  )
  expect(await t.query(api.audio.channel, { code, lang: "fr" })).toMatchObject([
    { status: "failed", url: null },
  ])
})

test("a made-up verse is rejected and ambiguous TTS failure is never replayed", async () => {
  const t = setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  await t.mutation(api.rooms.publish, { ...host, en: "Peace", fr: "Paix" })
  const jobs = await t.run((ctx) => ctx.db.query("segments").take(2))
  request.mockResolvedValueOnce(
    Response.json({
      choices: [
        { message: { content: "Paz, Juan 3:16" }, finish_reason: "stop" },
      ],
    })
  )
  request.mockRejectedValueOnce(new Error("timeout"))
  for (const lang of ["es", "fr", "fr"])
    await t.action(internal.speech.generate, {
      id: jobs.find((j) => j.lang === lang)!._id,
    })
  expect(request).toHaveBeenCalledTimes(2)
  expect(
    (await t.query(api.rooms.watch, { code: host.code }))?.captions
  ).toEqual([{ sequence: 1, en: "Peace", fr: "Paix" }])
})

test("English audio is scoped, size limited, sequential and atomic with WAV storage", async () => {
  const t = setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  const { code } = host
  const { streamId } = await t.action(api.speech.token, host)
  const clip = {
    ...host,
    streamId,
    chunk: 1,
    capturedAt: Date.now(),
    pcm: new ArrayBuffer(32000),
  }
  const upload = api.audio.original
  await expect(t.mutation(upload, { ...clip, hostKey: "bad" })).rejects.toThrow(
    /host/
  )
  await expect(
    t.mutation(upload, { ...clip, streamId: "bad" })
  ).rejects.toThrow(/Inactive/)
  for (const size of [0, 3199, 32002, 64000])
    await expect(
      t.mutation(upload, { ...clip, pcm: new ArrayBuffer(size) })
    ).rejects.toThrow(/chunk/)
  for (const chunk of [1, 1, 3]) await t.mutation(upload, { ...clip, chunk })
  expect(await t.query(api.audio.channel, { code, lang: "en" })).toMatchObject([
    { sequence: 1, status: "ready" },
    { sequence: 3, status: "ready" },
  ])
  const files = await t.run((ctx) => ctx.db.system.query("_storage").take(5))
  expect(files).toHaveLength(2)
  expect(files[0]).toMatchObject({ size: 32044, contentType: "audio/wav" })
  const wavFile = await t.run((ctx) =>
    ctx.storage.get(files[0]._id).then((blob) => blob!.arrayBuffer())
  )
  expect(new DataView(wavFile).getUint32(24, true)).toBe(16000)
  await t.action(api.speech.token, host)
  await expect(t.mutation(upload, clip)).rejects.toThrow(/Inactive/)
  await t.mutation(api.rooms.end, host)
  const late = { ...clip, chunk: 2 }
  await expect(t.mutation(upload, late)).resolves.toBeNull()
  await expect(t.mutation(upload, { ...late, hostKey: "bad" })).rejects.toThrow(
    /host/
  )
  expect(
    await t.run((ctx) => ctx.db.system.query("_storage").take(5))
  ).toHaveLength(2)
  expect(await t.query(api.audio.channel, { code, lang: "en" })).toHaveLength(2)
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  expect(await t.run((ctx) => ctx.db.system.query("_storage").take(1))).toEqual(
    []
  )
})

test("turn receipts survive caption eviction and token requests are throttled", async () => {
  const t = setup()
  const host = await t.mutation(api.rooms.create, { title: "Morning" })
  for (let i = 0; i < 4; i++) await t.action(api.speech.token, host)
  await expect(t.action(api.speech.token, host)).rejects.toThrow(/limit/)
  for (let i = 1; i <= 25; i++) {
    await t.mutation(api.rooms.publish, {
      ...host,
      turnId: "capture:" + i,
      en: "Hi",
      browserTranslated: true,
    })
    vi.advanceTimersByTime(1000)
  }
  await t.mutation(api.rooms.publish, {
    ...host,
    turnId: "capture:1",
    en: "Hi",
  })
  expect(
    (await t.query(api.rooms.watch, { code: host.code }))?.captions.at(-1)
      ?.sequence
  ).toBe(25)
  expect(request).toHaveBeenCalledTimes(4)
})

test("manual text and host translation never trigger another translator", async () => {
  const t = setup()
  const host = await t.mutation(api.rooms.create, { title: "Welcome" })
  await t.mutation(api.rooms.publish, {
    ...host,
    en: "Hello",
    fr: "Bonjour",
    browserTranslated: true,
  })
  vi.advanceTimersByTime(1)
  await t.finishInProgressScheduledFunctions()
  expect(request).toHaveBeenCalledOnce()
  expect(request.mock.calls[0][0]).toContain("tts.us")
  const code = host.code
  expect(await t.query(api.audio.channel, { code, lang: "es" })).toMatchObject([
    { status: "unavailable" },
  ])
  expect(await t.query(api.audio.channel, { code, lang: "fr" })).toMatchObject([
    { status: "ready" },
  ])
})

test("Spanish output can expand beyond the English input limit and still reach TTS once", async () => {
  const t = setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  await t.mutation(api.rooms.publish, { ...host, en: "Peace. ".repeat(80) })
  const es = await t.run(async (ctx) =>
    (await ctx.db.query("segments").take(2)).find((c) => c.lang === "es")!
  )
  const text = "La paz sea con ustedes. ".repeat(32).trim()
  request.mockResolvedValueOnce(
    Response.json({
      choices: [{ message: { content: text }, finish_reason: "stop" }],
    })
  )
  await t.action(internal.speech.generate, { id: es._id })
  expect(request).toHaveBeenCalledTimes(2)
  expect(JSON.parse(String(request.mock.calls[1][1].body))).toMatchObject({
    language: "spanish",
    text,
  })
  expect(
    await t.query(api.audio.channel, { code: host.code, lang: "es" })
  ).toMatchObject([{ status: "ready" }])
})
