/// <reference types="vite/client" />
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { convexTest } from "convex-test"
import workflow from "@convex-dev/workflow/test"
import rateLimiter from "@convex-dev/rate-limiter/test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"

const modules = import.meta.glob("../convex/**/*.ts")
async function setup() {
  const backend = convexTest(schema, modules)
  rateLimiter.register(backend)
  workflow.register(backend)
  const t = backend.withIdentity({
    client_id: "client_test_app",
    subject: "host",
  })
  await t.mutation(api.rooms.saveChurch, { name: "Test Church" })
  return t
}

const request = vi.fn(async (url: string, init: RequestInit) => {
  const body = JSON.parse(String(init.body))
  if (url === "https://token.assemblyai.com/v1/token")
    return Response.json({ token: "temporary" })
  if (
    url ===
    "https://api.cloudflare.com/client/v4/accounts/test-account/ai/v1/chat/completions"
  )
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
    return new Response(Uint8Array.of(0xff, 0xf3, 0x64, 0xc0, 0, 0), {
      headers: { "content-type": "audio/mpeg" },
    })
  throw new Error()
})
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv("ASSEMBLYAI_API_KEY", "test-secret")
  vi.stubEnv("TTS_DELIVERY", undefined)
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account")
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test-provider")
  vi.stubGlobal("fetch", request)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  request.mockClear()
})

test("only a live host can mint scoped temporary tokens and the window never renews", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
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
  vi.stubEnv("CLOUDFLARE_AI_MODEL", "selected-model")
  const t = await setup()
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
    .filter(([url]) => url.includes("api.cloudflare.com"))
    .map(([, init]) => JSON.parse(String(init.body)).model)
  expect(models).toEqual(["selected-model", "selected-model"])
  const voices = request.mock.calls
    .filter(([url]) => url.includes("tts.us"))
    .map(([, init]) => JSON.parse(String(init.body)))
  expect(voices.map((v) => v.language).sort()).toEqual(["french", "spanish"])
  expect(
    voices.every(
      (v) =>
        v.model_id === "assemblyai-tts-1-1" &&
        v.encoding === "mp3" &&
        v.stream === true &&
        v.sample_rate === 24000 &&
        v.bit_rate === 48000 &&
        !("container" in v)
    )
  ).toBe(true)
  const storage = () => t.run((ctx) => ctx.db.system.query("_storage").take(5))
  expect((await storage()).map((f) => f.contentType)).toEqual([
    "audio/mpeg",
    "audio/mpeg",
  ])
  vi.advanceTimersByTime(120001)
  await t.finishInProgressScheduledFunctions()
  expect(await storage()).toHaveLength(2)
  vi.stubEnv("AUDIO_GRACE_MINUTES", "3")
  await t.mutation(api.rooms.end, host)
  vi.advanceTimersByTime(179999)
  await t.finishInProgressScheduledFunctions()
  expect(await storage()).toHaveLength(2)
  vi.advanceTimersByTime(2)
  await t.finishInProgressScheduledFunctions()
  expect(await storage()).toHaveLength(0)
  expect(await t.query(api.audio.channel, { code, lang: "es" })).toEqual([])
})

test("ending during a burst closes intake while both languages finish out of order", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "Test" })
  const { code } = host
  for (let i = 0; i < 8; i++)
    await t.mutation(api.rooms.publish, {
      ...host,
      en: "Peace",
      turnId: String(i),
    })
  const jobs = await t.run((ctx) =>
    ctx.db.query("segments").withIndex("by_channel").take(16)
  )
  expect(jobs).toHaveLength(16)
  const id = jobs[0]._id
  expect(await t.mutation(internal.audio.claim, { id })).toMatchObject({
    attempt: 1,
  })
  await t.mutation(api.rooms.end, host)
  await expect(
    t.mutation(api.rooms.publish, { ...host, en: "Late" })
  ).rejects.toThrow(/ended/)
  for (const job of jobs.slice(1).reverse())
    await t.action(internal.speech.generate, { id: job._id })
  expect(await t.mutation(internal.audio.translated, { id, text: "Paz" })).toBe(
    true
  )
  await t.mutation(internal.audio.complete, {
    id,
    attempt: 1,
    audio: new ArrayBuffer(3200),
  })
  for (const lang of ["fr", "es"] as const) {
    const clips = await t.query(api.audio.channel, { code, lang })
    expect(clips.map((c) => c.sequence)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(clips.every((c) => c.status === "ready" && c.url)).toBe(true)
  }
  const room = await t.query(api.rooms.watch, { code })
  expect(room?.ended).toBe(true)
  expect(room?.captions.every((c) => c.fr && c.es)).toBe(true)
  const guide = await t.run((ctx) => ctx.db.get("guides", room!.guideId!))
  expect(guide?.guide).toHaveLength(8)
  expect(guide?.guide.every((c) => c.fr && c.es)).toBe(true)
})

test("late and duplicate actions cannot reorder or regenerate clips", async () => {
  const t = await setup()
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
  expect(request).toHaveBeenCalledTimes(3)
  await t.mutation(internal.rooms.expire, { id: first.roomId })
  expect(await t.query(api.rooms.watch, { code })).toBeNull()
  expect(await t.run((ctx) => ctx.db.system.query("_storage").take(1))).toEqual(
    []
  )
  expect(await t.run((ctx) => ctx.db.query("turns").take(1))).toEqual([])
})

test("explicit overload allows one TTS retry, preserving the translation and stopping on failure", async () => {
  const t = await setup()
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
    request.mock.calls.filter(([url]) => url.includes("cloudflare"))
  ).toHaveLength(1)
  expect((await t.query(api.rooms.watch, { code }))?.captions[0].fr).toBe(
    "Paix"
  )
  expect(await t.query(api.audio.channel, { code, lang: "fr" })).toMatchObject([
    { status: "failed", url: null },
  ])
})

test("a made-up verse is rejected and ambiguous TTS failure is never replayed", async () => {
  const t = await setup()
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
  const t = await setup()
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
  const t = await setup()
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
  const t = await setup()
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
  const t = await setup()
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

test("Spanish audio publishes one shared prefix before EOF and deletes every part on expiry", async () => {
  vi.stubEnv("TTS_DELIVERY", "multipart")
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  await t.mutation(api.rooms.publish, {
    ...host,
    en: "Peace",
    es: "Paz",
    browserTranslated: true,
  })
  const job = await t.run(async (ctx) =>
    (await ctx.db.query("segments").take(2)).find((c) => c.lang === "es")!
  )
  const query = () =>
    t.query(api.audio.channel, { code: host.code, lang: "es" })
  let stream!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      stream = c
    },
  })
  request.mockResolvedValueOnce(
    new Response(body, {
      headers: { "Content-Type": "audio/pcm;rate=16000;channels=1" },
    })
  )
  const generation = t.action(internal.speech.generate, { id: job._id })
  stream.enqueue(new Uint8Array(31999))
  stream.enqueue(new Uint8Array(3201))
  await vi.waitFor(async () =>
    expect(await query()).toMatchObject([
      {
        status: "generating",
        url: null,
        parts: [expect.any(String)],
        playableAt: expect.any(Number),
      },
    ])
  )
  const [first] = await query()
  expect(
    await t.mutation(internal.audio.append, {
      id: job._id,
      attempt: 1,
      index: 0,
      pcm: new ArrayBuffer(32000),
    })
  ).toBe(false)
  stream.enqueue(new Uint8Array(96000))
  stream.close()
  await generation
  expect(await query()).toMatchObject([
    {
      status: "ready",
      url: expect.any(String),
      parts: [first.parts![0], expect.any(String)],
    },
  ])
  expect(
    request.mock.calls.filter(([url]) => url.includes("tts.us"))
  ).toHaveLength(1)
  const files = () => t.run((ctx) => ctx.db.system.query("_storage").take(5))
  expect((await files()).map((f) => f.size).sort((a, b) => a - b)).toEqual([
    3244, 32044, 96044,
  ])
  await t.mutation(internal.audio.expire, { id: job._id })
  expect(await files()).toHaveLength(0)
})

test("LiveKit grants microphone-only publishing to the active host and subscribe-only access to listeners", async () => {
  const { TokenVerifier } = await import("livekit-server-sdk")
  const secret = "unit-test-secret-only-".repeat(2)
  vi.stubEnv("LIVEKIT_URL", "wss://test.invalid")
  vi.stubEnv("LIVEKIT_API_KEY", "test")
  vi.stubEnv("LIVEKIT_API_SECRET", secret)
  const verify = new TokenVerifier("test", secret)
  const t = await setup()
  expect(await t.query(api.rooms.settings)).toEqual({
    speech: true,
    translation: true,
    titleTranslation: true,
    livekit: true,
  })
  const host = await t.mutation(api.rooms.create, { title: "A" })
  const { streamId, livekit } = await t.action(api.speech.token, host)
  expect(livekit).toBe(true)
  const listener = { code: host.code, streamId }
  const join = api.livekit.join
  await expect(t.action(join, listener)).rejects.toThrow(/unavailable/)
  await expect(
    t.action(join, { ...listener, hostKey: "wrong" })
  ).rejects.toThrow(/host/)
  const publisher = await t.action(join, { ...host, streamId })
  expect((await verify.verify(publisher.token)).video).toMatchObject({
    room: streamId,
    canSubscribe: false,
    canPublish: true,
    canPublishData: true,
    canPublishSources: ["microphone"],
  })
  await t.mutation(api.audio.setLive, { ...host, streamId, active: true })
  expect((await t.query(api.rooms.watch, { code: host.code }))?.liveAudio).toBe(
    streamId
  )
  const renewed = await t.action(api.speech.token, {
    ...host,
    resume: streamId,
  })
  expect(renewed.streamId).toBe(streamId)
  await expect(
    t.action(api.speech.token, { ...host, resume: "stale" })
  ).rejects.toThrow(/Inactive/)
  const ticket = await t.action(join, listener)
  expect((await verify.verify(ticket.token)).video).toMatchObject({
    room: streamId,
    canSubscribe: true,
    canPublish: false,
    canPublishData: false,
  })
  await t.mutation(api.audio.setLive, { ...host, streamId, active: false })
  expect(
    (await t.query(api.rooms.watch, { code: host.code }))?.liveAudio
  ).toBeUndefined()
  await expect(t.action(join, listener)).rejects.toThrow(/unavailable/)
  await t.mutation(api.rooms.end, host)
  await expect(t.action(join, { ...host, streamId })).rejects.toThrow()
})
test("one full buffered English queue fits a burst while excess uploads are limited", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  const { streamId } = await t.action(api.speech.token, host)
  const upload = (chunk: number) =>
    t.mutation(api.audio.original, {
      ...host,
      streamId,
      chunk,
      pcm: new ArrayBuffer(32000),
      capturedAt: Date.now(),
    })
  for (let chunk = 1; chunk <= 8; chunk++) await upload(chunk)
  await expect(upload(9)).rejects.toThrow(/Too many/)
})

test("LiveKit requires a WebSocket URL and both server credentials", async () => {
  vi.stubEnv("LIVEKIT_URL", "https://test.invalid")
  vi.stubEnv("LIVEKIT_API_KEY", "test")
  vi.stubEnv("LIVEKIT_API_SECRET", "test")
  const t = await setup()
  expect((await t.query(api.rooms.settings)).livekit).toBe(false)
  vi.stubEnv("LIVEKIT_URL", "wss://test.invalid")
  vi.stubEnv("LIVEKIT_API_SECRET", undefined)
  expect((await t.query(api.rooms.settings)).livekit).toBe(false)
  const host = await t.mutation(api.rooms.create, { title: "A" })
  expect((await t.action(api.speech.token, host)).livekit).toBe(false)
})

test("a shared MP3 opening reaches subscribers before EOF and a single full file replaces it", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  await t.mutation(api.rooms.publish, {
    ...host,
    en: "Hello",
    fr: "Bonjour",
    browserTranslated: true,
  })
  const job = await t.run(async (ctx) =>
    (await ctx.db.query("segments").take(2)).find((c) => c.lang === "fr")!
  )
  const query = () =>
    t.query(api.audio.channel, { code: host.code, lang: "fr" })
  let stream!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      stream = c
    },
  })
  request.mockResolvedValueOnce(
    new Response(body, { headers: { "Content-Type": "audio/mpeg" } })
  )
  const generating = t.action(internal.speech.generate, { id: job._id })
  const bytes = new Uint8Array(144 * 100)
  for (let i = 0; i < bytes.length; i += 144)
    bytes.set([0xff, 0xf3, 0x64, 0xc4], i)
  stream.enqueue(bytes.slice(0, 3))
  stream.enqueue(bytes.slice(3, 8641))
  await vi.waitFor(async () =>
    expect((await query())[0]?.inlineMp3?.byteLength).toBe(8640)
  )
  const [first] = await query()
  expect(first).toMatchObject({
    status: "generating",
    url: null,
    playableAt: expect.any(Number),
  })
  expect(new Uint8Array(first.inlineMp3!)).toEqual(bytes.slice(0, 8640))
  expect(
    await t.mutation(internal.audio.preview, {
      id: job._id,
      attempt: 1,
      intro: first.inlineMp3!,
    })
  ).toBe(false)
  stream.enqueue(bytes.slice(8641))
  stream.close()
  await generating
  const [last] = await query()
  expect(last).toMatchObject({
    status: "ready",
    url: expect.any(String),
    playableAt: first.playableAt,
  })
  expect(last.inlineMp3).toBeUndefined()
  const files = await t.run((ctx) => ctx.db.system.query("_storage").take(2))
  expect(files.map((f) => f.size)).toEqual([bytes.length])
  expect(request).toHaveBeenCalledOnce()
  await t.mutation(internal.audio.expire, { id: job._id })
  expect(await query()).toEqual([])
})

test("short MP3s are inline only on the latest turn and buffered mode remains available", async () => {
  vi.stubEnv("TTS_DELIVERY", "buffered")
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  for (let i = 0; i < 2; i++) {
    await t.mutation(api.rooms.publish, {
      ...host,
      en: "Hello",
      fr: "Bonjour",
      browserTranslated: true,
    })
    vi.advanceTimersByTime(1)
    await t.finishInProgressScheduledFunctions()
  }
  const [old, latest] = await t.query(api.audio.channel, {
    code: host.code,
    lang: "fr",
  })
  expect(old.inlineMp3).toBeUndefined()
  expect(latest.inlineMp3?.byteLength).toBe(6)
  expect(JSON.parse(String(request.mock.calls[0][1].body)).stream).toBe(false)
})

test.each(["fr", "es"] as const)(
  "recovers from a %s clarification or overload before speech",
  async (lang) => {
    const t = await setup()
    const host = await t.mutation(api.rooms.create, { title: "A" })
    await t.mutation(api.rooms.publish, { ...host, en: "Peace" })
    const job = await t.run(async (ctx) =>
      (await ctx.db.query("segments").take(2)).find((c) => c.lang === lang)!
    )
    const generate = () => t.action(internal.speech.generate, { id: job._id })
    request.mockResolvedValueOnce(
      lang === "fr"
        ? Response.json({
            choices: [
              {
                finish_reason: "stop",
                message: {
                  content:
                    "Je n’ai pas reçu le texte à traduire. Pourriez-vous fournir le texte ?",
                },
              },
            ],
          })
        : new Response(null, { status: 429 })
    )
    await generate()
    if (lang === "es") {
      expect(
        (await t.query(api.audio.channel, { code: host.code, lang }))[0].status
      ).toBe("queued")
      await generate()
    }
    expect(request).toHaveBeenCalledTimes(3)
    const expected = lang === "fr" ? "Paix" : "Paz"
    expect(
      (await t.query(api.rooms.watch, { code: host.code }))?.captions[0][lang]
    ).toBe(expected)
    expect(JSON.parse(String(request.mock.calls[2][1].body)).text).toBe(
      expected
    )
  }
)

test("repeated requests for source text are neither published nor voiced", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  await t.mutation(api.rooms.publish, { ...host, en: "Hello" })
  const job = await t.run(async (ctx) =>
    (await ctx.db.query("segments").take(2)).find((c) => c.lang === "fr")!
  )
  for (let i = 0; i < 2; i++)
    request.mockResolvedValueOnce(
      Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content:
                "Pourriez-vous me fournir l’extrait en anglais que vous souhaitez traduire en français ?",
            },
          },
        ],
      })
    )
  await t.action(internal.speech.generate, { id: job._id })
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls.every(([url]) => url.includes("cloudflare"))).toBe(
    true
  )
  expect(
    (await t.query(api.rooms.watch, { code: host.code }))?.captions[0].fr
  ).toBeUndefined()
})

test("persistent translation limits reach the host without provider details or voice calls", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  await t.mutation(api.rooms.publish, { ...host, en: "Hello" })
  const job = await t.run(async (ctx) =>
    (await ctx.db.query("segments").take(2)).find((c) => c.lang === "fr")!
  )
  for (let i = 0; i < 2; i++) {
    request.mockResolvedValueOnce(
      new Response("private details", { status: 429 })
    )
    await t.action(internal.speech.generate, { id: job._id })
  }
  const clips = await t.query(api.audio.channel, {
    code: host.code,
    lang: "fr",
  })
  expect(clips).toMatchObject([
    { status: "failed", translationFailure: "limit" },
  ])
  expect(JSON.stringify(clips)).not.toContain("private details")
  expect(request).toHaveBeenCalledTimes(2)
})

test("only the host can repair a missing translation once without repeating the other channels", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  await t.mutation(api.rooms.publish, { ...host, en: "Hello", es: "Hola" })
  const job = await t.run(async (ctx) =>
    (await ctx.db.query("segments").take(2)).find((c) => c.lang === "fr")!
  )
  await t.mutation(internal.audio.timeout, { id: job._id })
  const args = { ...host, sequence: 1, lang: "fr" as const, text: "Bonjour" }
  await expect(
    t.mutation(api.rooms.repair, { ...args, hostKey: "bad" })
  ).rejects.toThrow()
  await t.mutation(api.rooms.repair, args)
  await expect(t.mutation(api.rooms.repair, args)).rejects.toThrow()
  vi.advanceTimersByTime(1)
  await t.finishInProgressScheduledFunctions()
  expect(
    (await t.query(api.rooms.watch, { code: host.code }))?.captions
  ).toEqual([{ sequence: 1, en: "Hello", es: "Hola", fr: "Bonjour" }])
  expect(
    await t.query(api.audio.channel, { code: host.code, lang: "fr" })
  ).toMatchObject([{ status: "ready", sequence: 1 }])
  expect(request).toHaveBeenCalledTimes(2)
})

test("automatic translation restores private vocabulary in the published guide", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, {
    title: "A",
    glossary: "Hope | Espérance | Esperanza",
    study: true,
  })
  await t.mutation(api.rooms.publish, { ...host, en: "hope" })
  vi.advanceTimersByTime(1)
  await t.finishInProgressScheduledFunctions()
  await t.mutation(api.rooms.end, host)
  expect((await t.query(api.rooms.watch, { code: host.code }))?.guide).toEqual([
    { sequence: 1, en: "hope", fr: "Espérance", es: "Esperanza" },
  ])
  expect(request.mock.calls.every(([url]) => !url.includes("cloudflare"))).toBe(
    true
  )
})

test.each(["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"])(
  "missing %s disables optional Workers AI calls",
  async (key) => {
    vi.stubEnv(key, " ")
    const t = await setup()
    expect((await t.query(api.rooms.settings)).translation).toBe(false)
    expect(
      await t.action(api.study.ask, {
        code: "ABCDEF",
        question: "What?",
        lang: "en",
      })
    ).toBeNull()
    expect(request).not.toHaveBeenCalled()
  }
)

test("Workers AI uses Granite by default and sends credentials only to Cloudflare", async () => {
  vi.stubEnv("CLOUDFLARE_AI_MODEL", undefined)
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "Test" })
  await t.mutation(api.rooms.publish, { ...host, en: "Peace" })
  vi.advanceTimersByTime(1)
  await t.finishInProgressScheduledFunctions()
  const calls = request.mock.calls.filter(
    ([url]) =>
      url ===
      "https://api.cloudflare.com/client/v4/accounts/test-account/ai/v1/chat/completions"
  )
  expect(calls).toHaveLength(2)
  for (const [, init] of calls) {
    expect(new Headers(init.headers).get("authorization")).toBe(
      "Bearer test-provider"
    )
    expect(JSON.parse(String(init.body))).toMatchObject({
      model: "@cf/ibm-granite/granite-4.0-h-micro",
      max_tokens: 450,
    })
  }
  for (const [url, init] of request.mock.calls)
    if (!url.startsWith("https://api.cloudflare.com/"))
      expect(new Headers(init.headers).get("authorization")).not.toContain(
        "test-provider"
      )
})

test("automatic translation fills only a missing language on a microphone turn", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "Test" })
  await t.mutation(api.rooms.publish, {
    ...host,
    turnId: "mic:1:0",
    en: "Peace",
    fr: "La paix",
    browserTranslated: false,
  })
  vi.advanceTimersByTime(1)
  await t.finishInProgressScheduledFunctions()
  const calls = request.mock.calls.filter(([url]) =>
    url.includes("api.cloudflare.com")
  )
  expect(calls).toHaveLength(1)
  expect(JSON.parse(String(calls[0][1].body)).messages[0].content).toContain(
    "spanish"
  )
  expect(
    (await t.query(api.rooms.watch, { code: host.code }))?.captions
  ).toMatchObject([{ fr: "La paix", es: "Paz" }])
})

test("a timed-out translation retries once and rejects stale results", async () => {
  const t = await setup()
  const host = await t.mutation(api.rooms.create, { title: "A" })
  await t.mutation(api.rooms.publish, { ...host, en: "Test" })
  const id = await t.run(
    async (ctx) => (await ctx.db.query("segments").first())!._id
  )
  expect(await t.mutation(internal.audio.claim, { id })).toMatchObject({
    attempt: 1,
  })
  await t.mutation(internal.audio.timeout, { id })
  expect(await t.mutation(internal.audio.claim, { id })).toMatchObject({
    attempt: 2,
  })
  expect(
    await t.mutation(internal.audio.translated, {
      id,
      text: "Late",
      attempt: 1,
    })
  ).toBe(false)
  await t.mutation(internal.audio.timeout, { id })
  expect(
    await t.mutation(internal.audio.translated, {
      id,
      text: "Current",
      attempt: 2,
    })
  ).toBe(true)
  await t.mutation(internal.audio.complete, {
    id,
    attempt: 2,
    retry: true,
    failure: "busy",
    disabled: false,
  })
  expect(await t.mutation(internal.audio.claim, { id })).toBeNull()
})
