/// <reference types="vite/client" />
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { convexTest } from "convex-test"
import workflow from "@convex-dev/workflow/test"
import rateLimiter from "@convex-dev/rate-limiter/test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"

const modules = import.meta.glob("../convex/**/*.ts")
const { create, watch, publish, end } = api.rooms

async function setup({ existingOptOut = false } = {}) {
  const backend = convexTest(schema, modules)
  rateLimiter.register(backend)
  workflow.register(backend)
  const t = backend.withIdentity({
    client_id: "client_test_app",
    subject: "host",
  })
  // A pre-existing church with demos off isolates tests of real-service data
  // and provider calls from the shared sample collection.
  if (existingOptOut)
    await t.run((ctx) =>
      ctx.db.insert("churches", {
        owner: "host",
        name: "Test Church",
        showDemos: false,
      })
    )
  else await t.mutation(api.rooms.saveChurch, { name: "Test Church" })
  return t
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

test("the join code reveals only public data, even after a caption", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "  Welcome  " })
  expect(host.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  const other = await t.mutation(create, { title: "Other" })
  const words = { en: "Peace", fr: "Paix", es: "Paz" }
  await t.mutation(publish, { ...host, ...words })
  expect(await t.query(watch, { code: host.code })).toEqual({
    churchName: "Test Church",
    title: "Welcome",
    guide: [],
    attendance: true,
    referenceRevision: 0,
    ended: false,
    captions: [{ sequence: 1, ...words }],
  })
  expect((await t.query(watch, { code: other.code }))?.captions).toEqual([])
  expect(await t.query(watch, { code: "bad" })).toBeNull()
})

test("another host cannot write to or close a service", async () => {
  const t = await setup()
  const { code } = await t.mutation(create, { title: "Morning" })
  const { hostKey } = await t.mutation(create, { title: "Evening" })
  await expect(
    t.mutation(publish, { code, hostKey, en: "No" })
  ).rejects.toThrow(/Only the host/)
  await expect(t.mutation(end, { code, hostKey })).rejects.toThrow(
    /Only the host/
  )
})

test("checks titles and all caption languages before publishing", async () => {
  const t = await setup()
  for (const title of ["  ", "a".repeat(81)]) {
    await expect(t.mutation(create, { title })).rejects.toThrow(/title/)
  }
  const host = await t.mutation(create, { title: "Morning" })
  for (const text of [
    { en: " " },
    { en: "Hi", fr: "x".repeat(601) },
    { en: "Hi", es: "x".repeat(601) },
  ]) {
    await expect(t.mutation(publish, { ...host, ...text })).rejects.toThrow(
      /600/
    )
  }
})

test("only the latest 24 lines are kept and missing translations stay absent", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Morning" })
  for (let i = 0; i < 26; i++) {
    await t.mutation(publish, { ...host, en: " Hi ", fr: " " })
    vi.advanceTimersByTime(1000)
  }
  const room = await t.query(watch, { code: host.code })
  expect(room?.captions).toHaveLength(24)
  expect(room?.captions[0]).toEqual({ sequence: 3, en: "Hi" })
  expect(room?.captions.at(-1)?.sequence).toBe(26)
})

test("closing freezes captions and scheduled expiry removes the room", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Morning" })
  const key = { code: host.code }
  await t.mutation(publish, { ...host, en: "Welcome." })
  await t.mutation(end, host)
  expect(await t.query(watch, key)).toMatchObject({
    ended: true,
    captions: [{ en: "Welcome." }],
  })
  await expect(t.mutation(publish, { ...host, en: "No" })).rejects.toThrow(
    /ended/
  )
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  expect(await t.query(watch, key)).toBeNull()
})

test("a burst of captions is limited per room", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Morning" })
  const other = await t.mutation(create, { title: "Evening" })
  for (let i = 0; i < 10; i++) await t.mutation(publish, { ...host, en: "Hi" })
  await expect(t.mutation(publish, { ...host, en: "Hi" })).rejects.toThrow(
    /quickly/
  )
  await t.mutation(publish, { ...other, en: "Hi" })
})

test("only the active host can share valid Bible defaults and pin or clear a passage", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Service" })
  const { code } = host
  const scripture = { en: "web", fr: "darby", es: "sse", pin: "Mark 4:35-41" }
  const save = api.rooms.setScripture
  await expect(
    t.mutation(save, { ...host, hostKey: "bad", scripture })
  ).rejects.toThrow()
  for (const invalid of [
    { en: "darby" },
    { pin: "John 50:1" },
    { pin: "John 3:16 extra" },
  ]) {
    await expect(
      t.mutation(save, { ...host, scripture: { ...scripture, ...invalid } })
    ).rejects.toThrow()
  }
  await t.mutation(save, { ...host, scripture })
  expect((await t.query(watch, { code }))?.scripture).toEqual({
    ...scripture,
    pin: "Mark 4:35–41",
  })
  await t.mutation(save, { ...host, scripture: { ...scripture, pin: "" } })
  expect((await t.query(watch, { code }))?.scripture?.pin).toBe("")
  await t.mutation(end, host)
  await expect(t.mutation(save, { ...host, scripture })).rejects.toThrow()
})

test("a split citation survives eviction without retaining the old caption", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Morning" })
  for (let i = 0; i < 26; i++) {
    await t.mutation(publish, {
      ...host,
      en: ["Read John three", "sixteen."][i] ?? "Next",
    })
    vi.advanceTimersByTime(1000)
  }
  const room = await t.query(watch, { code: host.code })
  expect(room?.earlierReferences).toEqual(["John 3:16"])
  expect(room?.captions.every((c) => c.en === "Next")).toBe(true)
})

test("operator actions survive a fresh subscription and reset follow-up context", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Test" })
  const args = { code: host.code }
  const edit = api.rooms.editReference
  const read = async () => (await t.query(watch, args))?.earlierReferences
  await t.mutation(publish, { ...host, en: "John 3:16", turnId: "mic:0" })
  await t.mutation(publish, { ...host, en: "John 3:17", turnId: "mic:0" })
  expect(await read()).toEqual(["John 3:16"])
  await expect(
    t.mutation(edit, { ...host, hostKey: "bad", replacement: "Romans 8:28" })
  ).rejects.toThrow()
  await expect(
    t.mutation(edit, { ...host, replacement: "John 3:40" })
  ).rejects.toThrow()
  await t.mutation(edit, {
    ...host,
    remove: "John 3:16",
    replacement: "Romans 8:28",
  })
  await t.mutation(publish, { ...host, en: "the next verse" })
  expect(await read()).toEqual(["Romans 8:28", "Romans 8:29"])
  await t.mutation(edit, { ...host, remove: "Romans 8:29", replacement: "" })
  await t.mutation(publish, { ...host, en: "verse 30" })
  expect(await read()).toEqual(["Romans 8:28"])
  await t.mutation(edit, { ...host, replacement: "Psalm 119:1" })
  expect(await read()).toEqual(["Romans 8:28", "Psalms 119:1"])
})
test("unfinished chapter and compound number never flash during a split", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Test" })
  for (const en of ["John chapter three", "verse thirty"]) {
    await t.mutation(publish, { ...host, en })
    expect(
      (await t.query(watch, { code: host.code }))?.earlierReferences
    ).toBeUndefined()
  }
  await t.mutation(publish, { ...host, en: "six" })
  vi.advanceTimersByTime(1900)
  await t.finishInProgressScheduledFunctions()
  expect(
    (await t.query(watch, { code: host.code }))?.earlierReferences
  ).toEqual(["John 3:36"])
  await t.mutation(publish, { ...host, en: "chapter four" })
  vi.advanceTimersByTime(1900)
  await t.finishInProgressScheduledFunctions()
  expect(
    (await t.query(watch, { code: host.code }))?.earlierReferences
  ).toEqual(["John 3:36", "John 4"])
})

import { serviceReferences } from "../lib/scripture"
test("Genesis 2:3 reaches French listeners with either backend and stays dismissed", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Test" })
  const en = "Genesis chapter 2 verse 3"
  const fr = "Genèse Chapitre 2, Verset 3."
  const legacy = {
    title: "Test",
    ended: false,
    captions: [{ sequence: 1, en, fr }],
  }
  expect(serviceReferences(legacy)).toEqual(["Genesis 2:3"])
  expect(
    serviceReferences(
      {
        ...legacy,
        captions: [
          { sequence: 1, en: "Genesis chapter 2" },
          { sequence: 2, en: "verse 3" },
        ],
      },
      1
    )
  ).toEqual([])
  expect(
    serviceReferences(
      {
        ...legacy,
        captions: [
          { sequence: 1, en: "Genesis chapter 2" },
          { sequence: 2, en: "verse 3" },
        ],
      },
      2
    )
  ).toEqual(["Genesis 2:3"])
  await t.mutation(publish, { ...host, en, fr, turnId: "mic:1" })
  const load = async () => (await t.query(watch, { code: host.code }))!
  const room = await load()
  expect(room.earlierReferences).toEqual(["Genesis 2:3"])
  expect(serviceReferences(room)).toEqual(["Genesis 2:3"])
  await t.mutation(api.rooms.editReference, {
    ...host,
    remove: "Genesis 2:3",
    replacement: "",
  })
  expect(serviceReferences(await load())).toEqual([])
})

test("study sampling is automatic, bounded and publicly retained beyond room expiry", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "A" })
  const key = { code: host.code }
  for (let i = 1; i <= 70; i++) {
    await t.mutation(publish, { ...host, en: "Line " + i })
    vi.advanceTimersByTime(1000)
  }
  expect((await t.query(watch, key))?.guide).toEqual([])
  await t.mutation(end, host)
  expect((await t.query(watch, key))?.serviceDate).toEqual(expect.any(Number))
  const guide = (await t.query(watch, key))?.guide
  expect(guide?.length).toBeLessThanOrEqual(16)
  expect(guide?.at(0)?.sequence).toBe(1)
  expect(guide?.at(-1)?.sequence).toBe(70)
  const id = (await t.query(watch, key))!.guideId!

  await t.finishAllScheduledFunctions(vi.runAllTimers)
  expect(await t.query(watch, key)).toBeNull()
  const detail = await t.query(api.study.detail, { id })
  expect(detail?.guide).toEqual(guide)
  expect(detail).not.toHaveProperty("hostKey")
  expect(detail).not.toHaveProperty("studyNamespace")
  const library = await t.query(api.study.library, {
    paginationOpts: { numItems: 10, cursor: null },
  })
  expect(library.page.map((item) => item.id)).toContain(id)
})
test("glossary and counts are host-only and listener tabs move languages and age out", async () => {
  const t = await setup()
  const glossary = "Peace | Paix | Paz"
  const host = await t.mutation(create, { title: "A", glossary })
  const tab = { code: host.code, tab: crypto.randomUUID() }
  await t.mutation(api.rooms.heartbeat, { ...tab, lang: "fr" })
  await t.mutation(api.rooms.heartbeat, { ...tab, lang: "es" })
  expect(
    await t.query(api.rooms.dashboard, { ...host, refresh: 0 })
  ).toMatchObject({ fr: 0, es: 1, glossary })
  expect(
    await t.query(api.rooms.dashboard, {
      ...host,
      hostKey: "other",
      refresh: 0,
    })
  ).toBeNull()
  expect(await t.query(watch, { code: host.code })).not.toHaveProperty(
    "glossary"
  )
  vi.advanceTimersByTime(61000)
  expect(
    await t.query(api.rooms.dashboard, { ...host, refresh: 1 })
  ).toMatchObject({ fr: 0, es: 0 })
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  expect(await t.run((ctx) => ctx.db.query("listeners").first())).toBeNull()
})
test("invalid glossary entries fail at room creation", async () => {
  const t = await setup()
  for (const glossary of ["a|b", "a|b|c\nA|d|e", "a|b|3:16", "a| |c"])
    await expect(t.mutation(create, { title: "A", glossary })).rejects.toThrow(
      /unique English/
    )
})

test("only the host can curate five teachings and release them after the service", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Study", study: true })
  const key = { code: host.code }
  const mark = { ...host, sequence: 1, include: true }
  await expect(
    t.mutation(api.rooms.teaching, { ...mark, hostKey: "wrong" })
  ).rejects.toThrow(/Only the host/)
  for (let i = 1; i <= 6; i++)
    await t.mutation(publish, { ...host, en: "Line " + i })
  for (let i = 1; i <= 5; i++)
    await t.mutation(api.rooms.teaching, { ...mark, sequence: i })
  await expect(
    t.mutation(api.rooms.teaching, { ...mark, sequence: 6 })
  ).rejects.toThrow(/five/)
  await t.mutation(api.rooms.teaching, { ...mark, include: false })
  expect((await t.query(watch, key))?.teachings).toBeUndefined()
  expect(
    await t.query(api.rooms.selections, { ...host, hostKey: "wrong" })
  ).toEqual([])
  await t.mutation(end, host)
  expect(
    (await t.query(watch, key))?.teachings?.map((c) => c.sequence)
  ).toEqual([2, 3, 4, 5])
})

test("connected study shares earlier excerpts, scopes access and caps questions", async () => {
  vi.stubEnv("SUPERMEMORY_API_KEY", "test")
  vi.stubEnv("SERMON_NAMESPACE", "test-series")
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account")
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test")
  const request = vi.fn(async (url: string) =>
    Response.json(
      url.endsWith("/search")
        ? {
            results: [
              {
                chunk: "Earlier",
                included: {
                  document: {
                    metadata: { source: "sermonbridge", date: 1, title: "A" },
                  },
                },
              },
            ],
          }
        : url.endsWith("/document")
          ? { id: "abc", status: "queued" }
          : { choices: [{ message: { content: "Answer [1]" } }] }
    )
  )
  vi.stubGlobal("fetch", request)
  try {
    const t = await setup({ existingOptOut: true })
    const churchId = (await t.query(api.rooms.hostProfile))!.churchId!
    await t.run((ctx) =>
      ctx.db.insert("guides", {
        churchId,
        title: "A",
        date: 1,
        guide: [],
        earlierReferences: [],
      })
    )
    const host = await t.mutation(create, {
      title: "B",
      partnerStudy: true,
    })
    const args = { code: host.code, lang: "en" as const, question: "What?" }
    expect(await t.action(api.study.ask, args)).toBeNull()
    await t.mutation(publish, {
      ...host,
      en: "Test line",
      fr: "Test",
      es: "Test",
    })
    await t.mutation(end, host)
    await t.finishInProgressScheduledFunctions()
    await vi.advanceTimersByTimeAsync(1)
    await t.finishInProgressScheduledFunctions()
    const room = await t.query(watch, { code: host.code })
    expect(room?.partner).toMatchObject({
      status: "accepted",
      related: [{ text: "Earlier" }],
    })
    expect(
      request.mock.calls
        .map((c) => c[0])
        .filter((url) => url.includes("supermemory"))
    ).toEqual([
      `https://api.supermemory.ai/ns/test-series-${churchId}/search`,
      `https://api.supermemory.ai/ns/test-series-${churchId}/document`,
    ])
    for (let i = 0; i < 3; i++)
      expect(await t.action(api.study.ask, args)).toBe("Answer [1]")
    expect(await t.action(api.study.ask, args)).toBeNull()
    expect(
      request.mock.calls.filter(([url]) => url.endsWith("/search"))
    ).toHaveLength(4)
    const [, init] = request.mock.calls.at(-1) as unknown as [
      string,
      RequestInit,
    ]
    const messages = JSON.parse(String(init.body)).messages
    expect(JSON.parse(messages[1].content).sources).toEqual({
      "[1] Current": "Test line",
      "[2] Earlier": "Earlier",
    })
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test("partner archive is automatic even for legacy false flags and handles throttling", async () => {
  vi.stubEnv("SUPERMEMORY_API_KEY", "test")
  vi.stubEnv("SERMON_NAMESPACE", "test-series")
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account")
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test")
  const request = vi.fn(async () => new Response("", { status: 429 }))
  vi.stubGlobal("fetch", request)
  try {
    const t = await setup({ existingOptOut: true })
    expect((await t.query(api.rooms.settings)).partnerStudy).toBe(true)
    for (const partnerStudy of [false, true]) {
      request.mockClear()
      const host = await t.mutation(create, {
        title: "Service",
        study: true,
        partnerStudy,
      })
      await t.mutation(publish, {
        ...host,
        en: "Test line",
        fr: "Test",
        es: "Test",
      })
      await t.mutation(end, host)
      await vi.advanceTimersByTimeAsync(1)
      await t.finishInProgressScheduledFunctions()
      const room = await t.query(watch, { code: host.code })
      expect(room?.partner?.status).toBe("unavailable")
      expect(room?.guide).toHaveLength(1)
      // Workflow dispatch is independent of the archive action.
      for (let tick = 0; tick < 30 && request.mock.calls.length < 4; tick++) {
        await vi.advanceTimersByTimeAsync(200)
        await t.finishInProgressScheduledFunctions()
      }
      expect(request).toHaveBeenCalledTimes(4)
      expect(
        await t.action(api.study.ask, {
          code: host.code,
          lang: "fr",
          question: "Test?",
        })
      ).toBeNull()
      expect(request).toHaveBeenCalledTimes(6)
    }
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test("Ask AI resolves scripture follow-ups and scopes automatic archive searches", async () => {
  vi.stubEnv("SUPERMEMORY_API_KEY", "test")
  vi.stubEnv("SERMON_NAMESPACE", "test-series")
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account")
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test")
  const searches: string[] = []
  const request = vi.fn(async (url: string, init: RequestInit) => {
    if (url.includes("getbible.net")) {
      const genesis = url.endsWith("/1/2.json")
      return Response.json({
        abbreviation: "web",
        book_nr: genesis ? 1 : 58,
        chapter: genesis ? 2 : 11,
        verses: Array.from({ length: genesis ? 25 : 40 }, (_, i) => ({
          verse: i + 1,
          text: "Sample " + (i + 1),
        })),
      })
    }
    const body = JSON.parse(String(init.body))
    if (url.endsWith("/search")) {
      searches.push(body.query)
      return Response.json({
        results:
          body.query === "Earlier topic?"
            ? [
                {
                  metadata: { date: 1, title: "Older", source: "sermonbridge" },
                  chunk: "Topic match",
                },
              ]
            : [],
      })
    }
    if (url.endsWith("/document"))
      return Response.json({ id: "abc", status: "queued" })
    return Response.json({
      choices: [
        {
          message: {
            content: body.messages[1].content.includes("Topic match")
              ? "Result [2]"
              : "Missing",
          },
        },
      ],
    })
  })
  vi.stubGlobal("fetch", request)
  try {
    const t = await setup({ existingOptOut: true })
    const churchId = (await t.query(api.rooms.hostProfile))!.churchId!
    await t.run((ctx) =>
      ctx.db.insert("guides", {
        churchId,
        title: "Older",
        date: 1,
        guide: [],
        earlierReferences: [],
      })
    )
    const host = await t.mutation(create, {
      title: "Sample",
      partnerStudy: true,
    })
    await t.mutation(publish, {
      ...host,
      en: "Genesis 2:16 and Hebrews 11:4",
      fr: "Test",
      es: "Test",
    })
    await t.mutation(end, host)
    await vi.advanceTimersByTimeAsync(1)
    await t.finishInProgressScheduledFunctions()
    const args = {
      code: host.code,
      lang: "en" as const,
      question: "what do those scripture say",
    }
    const reply = await t.action(api.study.ask, args)
    expect(reply).toContain("16 Sample 16")
    expect(reply).toContain("4 Sample 4")
    const followUp = await t.action(api.study.ask, {
      ...args,
      previous: {
        question: "Which passage?",
        answer: "Hebrews chapter 11, verse 4.",
      },
    })
    expect(followUp).toContain("4 Sample 4")
    expect(followUp).not.toContain("Genesis")
    expect(searches).toHaveLength(3)
    expect(
      await t.action(api.study.ask, {
        ...args,
        question: "Earlier topic?",
      })
    ).toContain("[2] Older")
    expect(searches.at(-1)).toBe("Earlier topic?")
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test("guides survive automatic expiry and link earlier shared references without private data", async () => {
  const t = await setup()
  const first = await t.mutation(create, { title: "First", study: false })
  await t.mutation(publish, { ...first, en: "Read Genesis 2:16." })
  expect(
    (
      await t.query(api.study.library, {
        paginationOpts: { numItems: 5, cursor: null },
      })
    ).page
  ).toHaveLength(0)
  await t.mutation(end, first)
  vi.advanceTimersByTime(1000)
  const second = await t.mutation(create, { title: "Second" })
  await t.mutation(publish, { ...second, en: "Consider Genesis 2:16." })
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  const { page } = await t.query(api.study.library, {
    paginationOpts: { numItems: 5, cursor: null },
  })
  expect(page.map((g) => g.title)).toEqual(["Second", "First"])
  expect(
    (await t.query(api.study.detail, { id: page[0].id }))?.links
  ).toMatchObject([
    {
      id: page[1].id,
      title: "First",
      reason: "Genesis 2:16",
      shared: ["Genesis 2:16"],
    },
  ])
  expect(await t.query(api.study.detail, { id: "bad" })).toBeNull()
})
function studyJson([
  teaching,
  reasoning,
  example,
  practice,
  discussion,
]: string[]) {
  // Field order is not significant in JSON.
  return JSON.stringify({ discussion, practice, example, reasoning, teaching })
}

test("background study writing reads the transcript, retains all sections and survives provider errors", async () => {
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account")
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test")
  const parts = [
    "Core teaching",
    "Reasoning",
    "Passage",
    "Action",
    "Reflection",
  ]
  const request = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    return Response.json({
      choices: [
        {
          message: {
            content: body.messages[0].content.includes("French")
              ? "invalid"
              : studyJson(parts),
          },
        },
      ],
    })
  })
  vi.stubGlobal("fetch", request)
  try {
    const t = await setup()
    const host = await t.mutation(create, { title: "Test" })
    await t.mutation(publish, {
      ...host,
      en: "Example material",
      fr: "Test",
      es: "Test",
    })
    await t.mutation(end, host)
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    const { page } = await t.query(api.study.library, {
      paginationOpts: { numItems: 1, cursor: null },
    })
    const result = await t.query(api.study.detail, { id: page[0].id })
    expect(result?.study).toEqual({ en: parts, es: parts })
    expect(result?.guide[0].en).toBe("Example material")
    expect(String(request.mock.calls[0][1].body)).toContain("Example material")
    expect(
      await t.action(api.study.ask, {
        code: page[0].id,
        lang: "en",
        question: "Topic?",
      })
    ).toBeTruthy()
    expect(page[0].writing).toBe("partial")
    const guideId = page[0].id
    const replacement = ["New", "Details", "Passage", "Action", "Questions"]
    const recovered = vi.fn(async () =>
      Response.json({
        choices: [{ message: { content: studyJson(replacement) } }],
      })
    )
    vi.stubGlobal("fetch", recovered)
    await t.mutation(api.rooms.retryStudy, { guideId })
    await t.mutation(api.rooms.retryStudy, { guideId })
    expect((await t.query(api.study.detail, { id: guideId }))?.writing).toBe(
      "pending"
    )
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    await t.mutation(api.rooms.retryStudy, { guideId })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(recovered).toHaveBeenCalledTimes(1)
    expect(await t.query(api.study.detail, { id: guideId })).toMatchObject({
      writing: "ready",
      study: { en: parts, fr: replacement, es: parts },
    })
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test("internal recovery rebuilds an entirely missing study from the original transcript", async () => {
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account")
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test")
  const parts = ["Teaching", "Reasoning", "Example", "Action", "Questions"]
  let offline = true
  const requests: string[] = []
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)).messages[1].content)
    if (offline) return new Response(null, { status: 503 })
    return Response.json({
      choices: [{ message: { content: studyJson(parts) } }],
    })
  })
  try {
    const t = await setup()
    const host = await t.mutation(create, { title: "Test" })
    await t.mutation(publish, {
      ...host,
      en: "Test line",
      fr: "Test",
      es: "Test",
    })
    await t.mutation(end, host)
    const guideId = (await t.query(watch, { code: host.code }))!.guideId!
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    const failed = await t.query(api.study.detail, { id: guideId })
    expect(failed?.writing).toBe("partial")
    expect(failed?.study).toBeUndefined()
    expect(requests).toHaveLength(6)
    offline = false
    await t.mutation(internal.rooms.recoverStudy, { guideId })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(requests).toHaveLength(9)
    expect(requests.every((text) => text.includes("Test line"))).toBe(true)
    expect(await t.query(api.study.detail, { id: guideId })).toMatchObject({
      writing: "ready",
      study: { en: parts, fr: parts, es: parts },
    })
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test.each(["length", "unsupported schema", "invalid fields"])(
  "study writing retries only the affected language after %s",
  async (failure) => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account")
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "test")
    const parts = ["Teaching", "Reasoning", "Example", "Action", "Questions"]
    const prompts: string[] = []
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body))
      const prompt = body.messages[0].content
      prompts.push(prompt)
      const concise = prompt.includes("five lines")
      if (!!body.response_format === concise)
        throw new Error("Unexpected schema mode")
      const rejected = prompt.includes("French") && !concise
      if (rejected && failure === "unsupported schema")
        return new Response(null, { status: 400 })
      const truncated = rejected && failure === "length"
      return Response.json({
        choices: [
          {
            finish_reason: truncated ? "length" : "stop",
            message: {
              content: truncated
                ? '{"teaching":"Incomplete'
                : rejected
                  ? JSON.stringify({ teaching: "Only one field" })
                  : concise
                    ? parts.map((part, i) => i + 1 + ". " + part).join("\n")
                    : studyJson(parts),
            },
          },
        ],
      })
    })
    try {
      const t = await setup()
      const host = await t.mutation(create, { title: "Test" })
      await t.mutation(publish, {
        ...host,
        en: "Example",
        fr: "Test",
        es: "Test",
      })
      await t.mutation(end, host)
      await t.finishAllScheduledFunctions(vi.runAllTimers)
      const { page } = await t.query(api.study.library, {
        paginationOpts: { numItems: 1, cursor: null },
      })
      const result = await t.query(api.study.detail, { id: page[0].id })
      expect(prompts).toHaveLength(4)
      expect(prompts[3]).toContain("five lines")
      expect(result?.writing).toBe("ready")
      expect(result?.study).toEqual({ en: parts, fr: parts, es: parts })
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  }
)

test("connections compare the earlier study and practice without copying captions into the preview", async () => {
  const t = await setup()
  const churchId = (await t.query(api.rooms.hostProfile))!.churchId!
  const id = await t.run(async (ctx) => {
    const shared = {
      guide: [{ sequence: 1, en: "Faith and trust" }],
      earlierReferences: ["John 3:16"],
    }
    await ctx.db.insert("guides", {
      churchId,
      ...shared,
      title: "Older",
      date: 1,
      study: {
        en: ["Teaching", "Reasoning", "Context", "Action", "Questions"],
        fr: ["Idée", "Argument", "Contexte", "Application", "Questions"],
      },
    })
    return ctx.db.insert("guides", {
      churchId,
      ...shared,
      title: "Later",
      date: 2,
      earlierReferences: ["John 3"],
    })
  })
  const guide = await t.query(api.study.detail, { id })
  expect(guide?.links[0]).toMatchObject({
    title: "Older",
    date: 1,
    shared: ["John 3:16"],
    theme: "faith",
    preview: {
      en: { teaching: "Teaching", practice: "Action" },
      fr: { teaching: "Idée", practice: "Application" },
    },
  })
  expect(guide?.links[0].preview.es.teaching).toBeUndefined()
})

test("questions prioritize a matching translated excerpt beyond the first five highlights", async () => {
  const t = await setup()
  const code = await t.run((ctx) =>
    ctx.db.insert("guides", {
      title: "Test",
      date: 1,
      earlierReferences: [],
      guide: [
        ...Array.from({ length: 6 }, (_, i) => ({
          sequence: i + 1,
          en: "Common subject " + i,
        })),
        { sequence: 7, en: "A quiet moment", fr: "Une prière en silence" },
      ],
    })
  )
  const result = await t.mutation(internal.study.reserve, {
    code,
    lang: "fr",
    question: "Comment prier ?",
  })
  expect(result?.current.split("\n")[0]).toBe("Une prière en silence")
})

test("an existing guide gains links as related sermons are published", async () => {
  const t = await setup({ existingOptOut: true })
  const churchId = (await t.query(api.rooms.hostProfile))!.churchId!
  const add = (date: number, en: string) =>
    t.run((ctx) =>
      ctx.db.insert("guides", {
        churchId,
        title: "Service",
        date,
        guide: [{ sequence: 1, en }],
        earlierReferences: [],
      })
    )
  const first = await add(1, "Faith")
  const links = async (id: string) =>
    (await t.query(api.study.detail, { id }))?.links
  expect(await links(first)).toEqual([])
  await add(2, "Garden")
  const newer = await add(3, "Trust")
  expect(await links(first)).toMatchObject([
    {
      id: newer,
      theme: "faith",
      preview: { en: { pair: { then: "Trust", now: "Faith" } } },
    },
  ])
  expect(await links(newer)).toMatchObject([{ id: first, theme: "faith" }])
  const sameDate = await add(1, "Believe")
  expect((await links(first))?.map((link) => link.id)).toEqual([
    newer,
    sameDate,
  ])
})

test("connections show the matching excerpts in French and fall back together to English", async () => {
  const t = await setup()
  const churchId = (await t.query(api.rooms.hostProfile))!.churchId!
  const id = await t.run(async (ctx) => {
    const add = (date: number, en: string, fr: string) =>
      ctx.db.insert("guides", {
        churchId,
        title: "Guide",
        date,
        guide: [{ sequence: 1, en, fr }],
        earlierReferences: [],
      })
    await add(1, "Faith", "La foi")
    return add(2, "Trust", "La confiance")
  })
  const link = (await t.query(api.study.detail, { id }))?.links[0]
  expect(link?.preview.fr.pair).toEqual({
    then: "La foi",
    now: "La confiance",
    language: "fr",
  })
  expect(link?.preview.es.pair).toEqual({
    then: "Faith",
    now: "Trust",
    language: "en",
  })
})

test("private live captions become searchable passages beyond the sample after expiry", async () => {
  const t = await setup({ existingOptOut: true })
  const host = await t.mutation(create, { title: "A" })
  const search = (words: string) =>
    t.query(api.study.discover, {
      words,
      paginationOpts: { numItems: 8, cursor: null },
    })
  for (let i = 1; i <= 155; i++) {
    await t.mutation(publish, {
      ...host,
      turnId: "turn-" + i,
      ...(i === 32
        ? {
            en: "Faith keeps us steady",
            fr: "La foi nous soutient",
            es: "La fe nos sostiene",
          }
        : { en: "Line " + i }),
    })
    vi.advanceTimersByTime(1000)
  }
  expect((await search("faith")).page).toEqual([])
  await t.mutation(end, host)
  const guideId = (await t.query(watch, { code: host.code }))!.guideId!
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  const detail = await t.query(api.study.detail, { id: guideId })
  expect(detail?.lineCount).toBe(155)
  expect(detail?.guide.some((c) => c.sequence === 32)).toBe(false)
  expect(detail?.topics).toContain("faith")
  for (const words of ["faith", "foi", "fe", "sostiene", "soutient"]) {
    const { page } = await search(words)
    expect(page).toMatchObject([{ guideId, sequence: 32 }])
    expect(page[0]).not.toHaveProperty("roomId")
  }
  const context = await t.query(api.study.passage, { guideId, sequence: 32 })
  expect(context[0].sequence).toBe(29)
  expect(context[3].fr).toBe("La foi nous soutient")
  expect(
    (await t.query(api.study.passage, { guideId, sequence: 155 })).at(-1)
      ?.sequence
  ).toBe(155)
})

test("a durable guide includes unsampled evidence and indexes every language in order", async () => {
  vi.stubEnv("SUPERMEMORY_API_KEY", "test")
  vi.stubEnv("SERMON_NAMESPACE", "series")
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test")
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test")
  const documents: string[] = []
  const prompts: string[] = []
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    if (url.endsWith("/search")) return Response.json({ results: [] })
    if (url.endsWith("/document")) {
      documents.push(body.content)
      return Response.json({ id: "ok" })
    }
    prompts.push(body.messages[1].content)
    return Response.json({
      choices: [
        {
          message: {
            content: studyJson([
              "Point",
              "Reason",
              "Example",
              "Practice",
              "Question",
            ]),
          },
        },
      ],
    })
  })
  try {
    const t = await setup({ existingOptOut: true })
    const host = await t.mutation(create, { title: "Study" })
    for (let i = 1; i <= 155; i++) {
      await t.mutation(publish, {
        ...host,
        en: "phrase-" + i + " " + "a".repeat(380),
        fr: "français-" + i,
        es: "español-" + i,
      })
      vi.advanceTimersByTime(1000)
    }
    await t.mutation(end, host)
    const id = (await t.query(watch, { code: host.code }))!.guideId!
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    const guide = await t.query(api.study.detail, { id })
    expect(guide?.writing).toBe("ready")
    expect(prompts.length).toBeGreaterThan(3)
    expect(prompts[0]).toContain("phrase-18 ")
    expect(prompts.at(-1)).toContain("phrase-155 ")
    expect(guide).not.toHaveProperty("draft")
    expect(documents.length).toBeGreaterThan(1)
    expect(documents.join(" ")).toContain("français-18")
    expect(documents.at(-1)).toContain("español-155")
    expect(documents.join(" ").match(/#\d+ EN:/g)).toHaveLength(155)
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test("a comparison cites the exact passages of two different services with surrounding context", async () => {
  const t = await setup()
  const ids = []
  for (const title of ["First service", "Second service"]) {
    const host = await t.mutation(create, { title })
    for (const en of [
      "Introduction " + title,
      "Faith and patience",
      "Closing " + title,
    ])
      await t.mutation(publish, { ...host, en })
    await t.mutation(end, host)
    ids.push((await t.query(watch, { code: host.code }))!.guideId!)
    await vi.advanceTimersByTimeAsync(100)
    await t.finishInProgressScheduledFunctions()
  }
  const link = (await t.query(api.study.detail, { id: ids[1] }))?.links[0]
  expect(link?.preview.en.thenSequence).toBe(2)
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test")
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test")
  const request = vi.fn(async (url: string, init: RequestInit) => {
    expect(url).toContain("cloudflare")
    expect(init.method).toBe("POST")
    return Response.json({
      choices: [{ message: { content: "Comparison [1] [2]" } }],
    })
  })
  vi.stubGlobal("fetch", request)
  try {
    const result = await t.action(api.study.ask, {
      code: ids[1],
      lang: "en",
      linked: true,
      question: "Compare this teaching with earlier sermons",
    })
    expect(result).toMatchObject({
      links: [
        { id: ids[1], sequence: 2 },
        { id: ids[0], sequence: 2 },
      ],
    })
    const evidence = String(request.mock.calls[0][1].body)
    expect(evidence).toContain("Introduction First service")
    expect(evidence).toContain("Closing Second service")
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test("older public guides are indexed once without inventing missing captions", async () => {
  const t = await setup({ existingOptOut: true })
  const churchId = (await t.query(api.rooms.hostProfile))!.churchId!
  const guideId = await t.run((ctx) =>
    ctx.db.insert("guides", {
      churchId,
      title: "Old",
      date: 1,
      guide: [{ sequence: 20, en: "Courage" }],
      earlierReferences: [],
    })
  )
  await t.mutation(internal.study.indexLegacy, {})
  await t.mutation(internal.study.indexLegacy, {})
  const result = await t.query(api.study.discover, {
    words: "courage",
    paginationOpts: { cursor: null, numItems: 5 },
  })
  expect(result.page).toMatchObject([{ guideId, sequence: 20 }])
  expect(
    (await t.query(api.study.detail, { id: guideId }))?.lineCount
  ).toBeUndefined()
})

test("demos default on across host and public libraries and respect each church’s opt-out", async () => {
  const guest = convexTest(schema, modules)
  rateLimiter.register(guest)
  workflow.register(guest)
  const host = (subject: string) =>
    guest.withIdentity({ subject, client_id: "client_test_app" })
  const alice = host("a"),
    bob = host("b")
  for (const user of [alice, bob])
    await user.mutation(api.rooms.saveChurch, { name: "Church" })
  const a = (await alice.query(api.rooms.hostProfile))!.churchId!
  const b = (await bob.query(api.rooms.hostProfile))!.churchId!
  const paginationOpts = { numItems: 20, cursor: null }
  const list = async (churchId: typeof a) =>
    (
      await guest.query(api.study.library, {
        churchId,
        demo: true,
        paginationOpts,
      })
    ).page
  const search = async (churchId: typeof a) =>
    (
      await guest.query(api.study.discover, {
        churchId,
        words: "faith",
        paginationOpts,
      })
    ).page
  const toggle = api.study.setDemoVisibility
  await expect(guest.mutation(toggle, { visible: true })).rejects.toThrow(
    /Sign in/
  )
  expect((await host("a").query(api.rooms.hostProfile))?.showDemos).toBe(true)
  const samples = await list(a)
  expect(samples).toHaveLength(5)
  expect(await list(b)).toEqual(samples)
  expect(
    (await alice.query(api.study.library, { demo: true, paginationOpts })).page
  ).toEqual(samples)
  expect((await search(a)).length).toBeGreaterThan(0)
  expect(await search(b)).toEqual(await search(a))
  await alice.mutation(toggle, { visible: false })
  await alice.mutation(api.rooms.saveChurch, { name: "Renamed" })
  expect((await host("a").query(api.rooms.hostProfile))?.showDemos).toBe(false)
  expect(await list(a)).toEqual([])
  expect(await search(a)).toEqual([])
  expect(await list(b)).toEqual(samples)
  await alice.mutation(toggle, { visible: true })
  expect(await list(a)).toEqual(samples)
})

test("faith demos are shared, searchable and separate from recorded services", async () => {
  const t = await setup()
  const paginationOpts = { numItems: 30, cursor: null }
  const host = await t.mutation(create, { title: "Real service" })
  await t.mutation(publish, { ...host, en: "Faith" })
  await t.mutation(end, host)
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  const { page } = await t.query(api.study.library, {
    demo: true,
    paginationOpts,
  })
  expect(page).toHaveLength(5)
  const services = await t.query(api.study.library, { paginationOpts })
  expect(services.page.map((g) => g.title)).toEqual(["Real service"])
  expect(
    (await t.query(api.study.detail, { id: services.page[0].id }))?.links
  ).toHaveLength(5)
  for (const { id } of page) {
    const g = await t.query(api.study.detail, { id })
    expect(g?.demo).toBeTruthy()
    expect(g?.topics).toContain("faith")
    expect(g?.links).toHaveLength(4)
    expect(g?.study?.fr).toHaveLength(5)
    expect(g?.study?.es).toHaveLength(5)
    expect(
      await t.query(api.study.passage, { guideId: id, sequence: 1 })
    ).toHaveLength(3)
  }
  for (const words of ["faith", "foi", "fe"]) {
    const hits = await t.query(api.study.discover, {
      words,
      collection: "demo",
      paginationOpts,
    })
    expect(new Set(hits.page.map((h) => h.guideId)).size).toBe(5)
  }
  const hits = await t.query(api.study.discover, {
    words: "faith",
    collection: "services",
    paginationOpts,
  })
  expect(hits.page.map((h) => h.title)).toEqual(["Real service"])
  const combined = await t.query(api.study.discover, {
    words: "faith",
    paginationOpts,
  })
  expect(new Set(combined.page.map((h) => h.guideId)).size).toBe(6)
  const evidence = await t.mutation(internal.study.reserve, {
    code: page[4].id,
    lang: "en",
    question: "Compare faith",
  })
  expect(evidence?.parallels.length).toBeGreaterThan(0)
  expect(
    evidence?.parallels.every((p) => page.some((g) => g.id === p.id))
  ).toBe(true)
})

test("churches without a saved preference see the shared samples, but unknown church links do not", async () => {
  const t = await setup()
  const churchId = await t.run((ctx) =>
    ctx.db.insert("churches", { owner: "legacy", name: "Legacy" })
  )
  const paginationOpts = { numItems: 20, cursor: null }
  const samples = () =>
    t.query(api.study.library, { churchId, demo: true, paginationOpts })
  const search = () =>
    t.query(api.study.discover, {
      churchId,
      collection: "demo",
      words: "faith",
      paginationOpts,
    })
  expect((await samples()).page).toHaveLength(5)
  expect((await search()).page.length).toBeGreaterThan(0)
  await t.run((ctx) => ctx.db.delete("churches", churchId))
  expect((await samples()).page).toEqual([])
  expect((await search()).page).toEqual([])
})

test("demo archival sends five multilingual studies to an isolated namespace only once", async () => {
  const t = await setup()
  await t.mutation(api.study.setDemoVisibility, { visible: true })
  vi.stubEnv("SUPERMEMORY_API_KEY", "test")
  vi.stubEnv("SERMON_NAMESPACE", "live-services")
  const documents = new Set<string>()
  const request = vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    if (url.endsWith("/search")) return Response.json({ results: [] })
    documents.add(body.id)
    return Response.json({ id: body.id, status: "queued" })
  })
  vi.stubGlobal("fetch", request)
  try {
    await t.mutation(api.study.setDemoVisibility, { visible: true })
    await t.mutation(api.study.setDemoVisibility, { visible: true })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    await t.mutation(internal.study.retryFaithArchive, {})
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(documents.size).toBe(5)
    expect(request).toHaveBeenCalledTimes(10)
    for (const [url, init] of request.mock.calls) {
      expect(url).toContain("/ns/sermonbridge-faith-demo-v2/")
      if (url.endsWith("/document"))
        expect(JSON.parse(String(init.body)).content).toMatch(
          /EN: .*\nFR: .*\nES: /
        )
    }
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test("the faith series refreshes existing samples and their search rows without breaking bookmarks", async () => {
  const t = await setup({ existingOptOut: true })
  const id = await t.run(async (ctx) => {
    const guideId = await ctx.db.insert("guides", {
      demo: true,
      title: "Old",
      date: Date.UTC(1899, 0, 1),
      guide: [],
      earlierReferences: [],
      studyNamespace: "sermonbridge-faith-demo-v1",
      archiveStatus: "accepted",
      related: [{ title: "Old", date: 1, text: "old" }],
    })
    await ctx.db.insert("transcript", {
      guideId,
      demo: true,
      sequence: 1,
      en: "outdated",
      published: true,
      search: "outdated",
    })
    return guideId
  })
  // A direct bookmark can open before the host re-enables demos.
  const expectedDate = Date.UTC(2026, 11, 20, 10)
  const paginationOpts = { numItems: 20, cursor: null }
  expect((await t.query(api.study.detail, { id }))?.serviceDate).toBe(
    expectedDate
  )
  expect(
    (await t.query(api.study.library, { demo: true, paginationOpts })).page
  ).toEqual([])
  expect(
    (
      await t.query(api.study.discover, {
        guideId: id,
        words: "outdated",
        paginationOpts,
      })
    ).page[0].date
  ).toBe(expectedDate)
  await t.mutation(api.study.setDemoVisibility, { visible: true })
  await t.mutation(api.study.setDemoVisibility, { visible: true })
  const g = await t.query(api.study.detail, { id })
  expect(g).toMatchObject({
    title: "Beyond the Voice Note",
    demo: "how-faith-comes",
    serviceDate: Date.UTC(2026, 11, 20, 10),
    partner: { related: [] },
  })
  expect(await t.run(async (ctx) => (await ctx.db.get(id))?.date)).toBe(
    expectedDate
  )
  expect(
    (await t.query(api.study.library, { demo: true, paginationOpts })).page
  ).toHaveLength(5)
  expect(
    (
      await t.query(api.study.discover, {
        guideId: id,
        words: "outdated",
        paginationOpts,
      })
    ).page
  ).toEqual([])
  expect(
    (
      await t.query(api.study.discover, {
        guideId: id,
        words: "voice",
        paginationOpts,
      })
    ).page
  ).toHaveLength(1)
})

test("Library keeps sample pagination separate from church services and honors the demo toggle", async () => {
  const t = await setup()
  const churchId = (await t.query(api.rooms.hostProfile))!.churchId!
  const id = await t.run((ctx) =>
    ctx.db.insert("guides", {
      churchId,
      title: "Sunday evening",
      date: Date.UTC(2026, 11, 15),
      guide: [{ sequence: 1, en: "Faith carries a friend" }],
      earlierReferences: ["Matthew 14:31"],
    })
  )
  const first = await t.query(api.study.library, {
    demo: true,
    paginationOpts: { numItems: 2, cursor: null },
  })
  expect(first.page).toHaveLength(2)
  expect(first.page.every((g) => g.demo)).toBe(true)
  const rest = await t.query(api.study.library, {
    demo: true,
    paginationOpts: { numItems: 10, cursor: first.continueCursor },
  })
  expect(rest.page).toHaveLength(3)
  expect(rest.page.every((g) => g.demo && g.date < first.page[1].date)).toBe(
    true
  )
  const services = await t.query(api.study.library, {
    demo: false,
    paginationOpts: { numItems: 10, cursor: null },
  })
  expect(services.page.map((g) => g.id)).toEqual([id])
  expect((await t.query(api.study.detail, { id }))?.links).toHaveLength(5)
  await t.mutation(api.study.setDemoVisibility, { visible: false })
  expect((await t.query(api.study.detail, { id }))?.links).toEqual([])
})

test("the preaching script links Scripture and all five samples after a simulated service", async () => {
  const { default: script } =
    await import("../sermons/whos-carrying-your-corner.md?raw")
  vi.setSystemTime(Date.UTC(2026, 11, 27, 10))
  const t = await setup()
  await t.mutation(api.study.setDemoVisibility, { visible: true })
  const host = await t.mutation(create, {
    title: "Who’s Carrying Your Corner?",
  })
  for (const line of script.slice(script.indexOf("Good morning")).split("\n")) {
    if (!line || line.startsWith("#") || /^\*[^*]/.test(line)) continue
    await t.mutation(publish, { ...host, en: line.replaceAll("**", "") })
    vi.advanceTimersByTime(1000)
  }
  await t.mutation(end, host)
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  const { page } = await t.query(api.study.library, {
    demo: false,
    paginationOpts: { numItems: 12, cursor: null },
  })
  expect(page[0].title).toBe("Who’s Carrying Your Corner?")
  const guide = await t.query(api.study.detail, {
    id: page[0].id,
  })
  expect(guide?.earlierReferences).toEqual(
    expect.arrayContaining([
      "Mark 2:1–12",
      "Mark 2:5",
      "Matthew 14:31",
      "Hebrews 11:8",
    ])
  )
  expect(guide?.links).toHaveLength(5)
})

test("service titles translate once and persist even if the guide publishes first", async () => {
  const t = await setup()
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account")
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test")
  const request = vi.fn(async (_url: string, init: RequestInit) => {
    const prompt = JSON.parse(String(init.body)).messages[0].content
    return Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: /french/i.test(prompt) ? "Une foi vivante" : "Una fe viva",
          },
        },
      ],
    })
  })
  vi.stubGlobal("fetch", request)
  try {
    const host = await t.mutation(create, {
      title: "Living faith",
      translateTitle: true,
    })
    await t.mutation(end, host)
    await vi.advanceTimersByTimeAsync(5)
    await t.finishInProgressScheduledFunctions()
    const titles = { fr: "Une foi vivante", es: "Una fe viva" }
    const room = await t.query(watch, { code: host.code })
    expect(room).toMatchObject({ title: "Living faith", titles })
    const id = room!.guideId!
    expect(await t.query(api.study.detail, { id })).toMatchObject({
      title: "Living faith",
      titles,
    })
    const { page } = await t.query(api.study.library, {
      paginationOpts: { numItems: 10, cursor: null },
    })
    expect(page[0].titles).toEqual(titles)
    expect(request).toHaveBeenCalledTimes(2)
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test("only the signed-in owner can resume, publish or manage private history", async () => {
  const guest = convexTest(schema, modules)
  rateLimiter.register(guest)
  workflow.register(guest)
  const owner = guest.withIdentity({
    client_id: "client_test_app",
    subject: "one",
  })
  const other = guest.withIdentity({
    client_id: "client_test_app",
    subject: "two",
  })
  await expect(guest.mutation(create, { title: "Test" })).rejects.toThrow(
    /Sign in/
  )
  await owner.mutation(api.rooms.saveChurch, { name: "Test Church" })
  const host = await owner.mutation(create, { title: "Test" })
  const code = { code: host.code }
  expect(await owner.query(api.rooms.resume, code)).toBe(host.hostKey)
  expect(await other.query(api.rooms.resume, code)).toBeNull()
  expect(await other.query(api.rooms.myServices)).toEqual([])
  expect(await owner.query(api.rooms.myServices)).toMatchObject([code])
  for (const outsider of [guest, other]) {
    await expect(
      outsider.mutation(publish, { ...host, en: "Test" })
    ).rejects.toThrow(/host/)
    await expect(outsider.mutation(end, host)).rejects.toThrow(/host/)
  }
  await owner.mutation(end, host)
  const paginationOpts = { numItems: 10, cursor: null }
  const history = () => owner.query(api.rooms.archive, { paginationOpts })
  const record = (await history()).page[0]
  const note = { id: record._id, note: "Private feedback" }
  await owner.mutation(api.rooms.saveNote, note)
  await expect(other.mutation(api.rooms.saveNote, note)).rejects.toThrow(
    /unavailable/
  )
  await expect(
    guest.query(api.rooms.archive, { paginationOpts })
  ).rejects.toThrow(/Sign in/)
  expect(
    (await other.query(api.rooms.archive, { paginationOpts })).page
  ).toEqual([])
  expect(await guest.query(watch, code)).toMatchObject({
    ended: true,
    guideId: record.guideId,
  })
  expect(JSON.stringify(await guest.query(watch, code))).not.toContain(
    note.note
  )
  await guest.finishAllScheduledFunctions(vi.runAllTimers)
  expect(await guest.query(watch, code)).toBeNull()
  expect((await history()).page).toMatchObject([{ note: note.note }])
})

test("WorkOS discovery uses the environment ID while host access requires this app", async () => {
  const config = (await import("../convex/auth.config")).default
  const issuer =
    "https://api.workos.com/user_management/client_test_environment"
  expect(config.providers).toContainEqual(
    expect.objectContaining({
      issuer,
      jwks: "https://api.workos.com/sso/jwks/client_test_environment",
      algorithm: "RS256",
    })
  )
  const backend = convexTest(schema, modules)
  rateLimiter.register(backend)
  const account = { issuer, subject: "one" }
  const owner = backend.withIdentity({
    ...account,
    client_id: "client_test_app",
  })
  expect(await owner.query(api.rooms.hostProfile)).toEqual({
    churchName: null,
    showDemos: false,
  })
  await owner.mutation(api.rooms.saveChurch, { name: "Test Church" })
  const room = await owner.mutation(create, { title: "Test" })
  for (const other of [
    backend.withIdentity(account),
    backend.withIdentity({ ...account, client_id: "client_other" }),
  ]) {
    expect(await other.query(api.rooms.hostProfile)).toBeNull()
    await expect(other.query(api.rooms.myServices)).rejects.toThrow(/Sign in/)
    await expect(other.mutation(end, room)).rejects.toThrow(/host/)
  }
})

test("church onboarding is private per host and preserves public service attribution", async () => {
  const guest = convexTest(schema, modules)
  rateLimiter.register(guest)
  workflow.register(guest)
  const alice = guest.withIdentity({
    subject: "a",
    client_id: "client_test_app",
  })
  const bob = guest.withIdentity({ subject: "b", client_id: "client_test_app" })
  const save = api.rooms.saveChurch
  await expect(guest.mutation(save, { name: "Test" })).rejects.toThrow(
    /Sign in/
  )
  await expect(alice.mutation(create, { title: "Test" })).rejects.toThrow(
    /church name/
  )
  for (const name of ["   ", "x".repeat(101)])
    await expect(alice.mutation(save, { name })).rejects.toThrow(/church name/)
  await alice.mutation(save, { name: "  First   Church  " })
  expect(await alice.query(api.rooms.hostProfile)).toMatchObject({
    churchName: "First Church",
  })
  expect(await bob.query(api.rooms.hostProfile)).toEqual({
    churchName: null,
    showDemos: false,
  })
  await bob.mutation(save, { name: "Second Church" })
  const host = await alice.mutation(create, { title: "Test" })
  await alice.mutation(save, { name: "Updated Church" })
  const next = await alice.mutation(create, { title: "Next" })
  expect((await guest.query(watch, { code: next.code }))?.churchName).toBe(
    "Updated Church"
  )
  expect((await guest.query(watch, { code: host.code }))?.churchName).toBe(
    "First Church"
  )
  expect(await bob.query(api.rooms.hostProfile)).toMatchObject({
    churchName: "Second Church",
  })
  await alice.mutation(end, host)
  const library = await guest.query(api.study.library, {
    churchId: (await alice.query(api.rooms.hostProfile))!.churchId!,
    paginationOpts: { numItems: 10, cursor: null },
  })
  expect(library.page[0].churchName).toBe("First Church")
  const detail = await guest.query(api.study.detail, { id: library.page[0].id })
  expect(detail?.churchName).toBe("First Church")
  expect(detail).not.toHaveProperty("owner")
})

test("same-name churches have separate libraries, search and owner-only sermon controls", async () => {
  const guest = convexTest(schema, modules)
  rateLimiter.register(guest)
  workflow.register(guest)
  const alice = guest.withIdentity({
    subject: "a",
    client_id: "client_test_app",
  })
  const bob = guest.withIdentity({ subject: "b", client_id: "client_test_app" })
  const paginationOpts = { cursor: null, numItems: 10 }
  for (const host of [alice, bob])
    await host.mutation(api.rooms.saveChurch, { name: "Same" })
  await alice.mutation(api.study.setDemoVisibility, { visible: false })
  const churchId = (await alice.query(api.rooms.hostProfile))!.churchId!
  const room = await alice.mutation(create, { title: "First" })
  await alice.mutation(publish, { ...room, en: "Faith and hope" })
  await alice.mutation(end, room)
  const guideId = (await guest.query(watch, { code: room.code }))!.guideId!
  vi.advanceTimersByTime(50)
  const other = await bob.mutation(create, { title: "Second" })
  await bob.mutation(publish, { ...other, en: "Faith and hope" })
  await bob.mutation(end, other)
  await vi.advanceTimersByTimeAsync(1)
  await guest.finishInProgressScheduledFunctions()
  await expect(
    guest.query(api.study.library, { paginationOpts })
  ).rejects.toThrow(/Sign in/)
  await expect(
    guest.query(api.study.discover, { words: "faith", paginationOpts })
  ).rejects.toThrow(/Sign in/)
  expect(
    (
      await guest.query(api.study.library, { churchId, paginationOpts })
    ).page.map((g) => g.title)
  ).toEqual(["First"])
  expect(
    (await bob.query(api.study.library, { paginationOpts })).page.map(
      (g) => g.title
    )
  ).toEqual(["Second"])
  const search = () =>
    guest.query(api.study.discover, {
      churchId,
      paginationOpts,
      words: "faith",
    })
  expect((await search()).page.map((line) => line.guideId)).toEqual([guideId])
  const detail = () => guest.query(api.study.detail, { id: guideId })
  expect((await detail())?.links).toEqual([])
  for (const outsider of [guest, bob]) {
    await expect(
      outsider.mutation(api.rooms.renameSermon, { guideId, title: "Bad" })
    ).rejects.toThrow()
    await expect(
      outsider.mutation(api.rooms.retryStudy, { guideId })
    ).rejects.toThrow()
    await expect(
      outsider.mutation(api.rooms.deleteSermon, { guideId })
    ).rejects.toThrow()
  }
  await expect(
    alice.mutation(api.rooms.renameSermon, { guideId, title: " " })
  ).rejects.toThrow()
  await alice.mutation(api.rooms.renameSermon, {
    guideId,
    title: " New title ",
  })
  expect((await detail())?.title).toBe("New title")
  expect(
    (await alice.query(api.rooms.archive, { paginationOpts })).page[0].title
  ).toBe("New title")
  expect((await search()).page[0].title).toBe("New title")
  await alice.mutation(api.rooms.deleteSermon, { guideId })
  expect(await detail()).toBeNull()
  expect(await guest.query(watch, { code: room.code })).toBeNull()
  expect((await search()).page).toEqual([])
  expect(
    (await alice.query(api.rooms.archive, { paginationOpts })).page
  ).toEqual([])
  await guest.finishAllScheduledFunctions(vi.runAllTimers)
  expect(
    await guest.run((ctx) =>
      ctx.db
        .query("transcript")
        .withIndex("by_guide_sequence", (q) => q.eq("guideId", guideId))
        .first()
    )
  ).toBeNull()
  expect(
    (await bob.query(api.study.library, { paginationOpts })).page[0].title
  ).toBe("Second")
})

test("church migration only attaches guides backed by an ownership record", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Owned" })
  await t.mutation(publish, { ...host, en: "Hope" })
  await t.mutation(end, host)
  const id = (await t.query(watch, { code: host.code }))!.guideId!
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  const legacy = await t.run(async (ctx) => {
    await ctx.db.patch("guides", id, { churchId: undefined })
    return ctx.db.insert("guides", {
      churchName: "Test Church",
      title: "Old",
      date: 1,
      earlierReferences: [],
      guide: [],
    })
  })
  await t.mutation(internal.rooms.attachChurches, {})
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  const paginationOpts = { cursor: null, numItems: 10 }
  expect(
    (await t.query(api.study.library, { paginationOpts })).page.map((g) => g.id)
  ).toEqual([id])
  expect(
    (await t.query(api.study.detail, { id: legacy }))?.churchId
  ).toBeUndefined()
  await expect(
    t.mutation(api.rooms.deleteSermon, { guideId: legacy })
  ).rejects.toThrow(/owner/)
})

test("recovery pages include older turns and captions until batched cleanup", async () => {
  const t = await setup()
  const host = await t.mutation(create, { title: "Test" })
  const args = { code: host.code, lang: "fr" as const }
  for (let i = 1; i <= 52; i++) {
    await t.mutation(publish, { ...host, en: String(i), fr: String(i) })
    vi.advanceTimersByTime(3000)
  }
  expect((await t.query(api.audio.channel, args))[0].sequence).toBe(29)
  const page = await t.query(api.audio.channel, { ...args, after: 3 })
  expect(page.map((c) => c.sequence)).toEqual(
    Array.from({ length: 24 }, (_, i) => i + 4)
  )
  expect(
    await t.query(api.audio.playbackCaption, { ...args, sequence: 4 })
  ).toEqual({ sequence: 4, en: "4", fr: "4" })
  await t.mutation(end, host)
  vi.advanceTimersByTime(600001)
  for (let i = 0; i < 8; i++) {
    await t.finishInProgressScheduledFunctions()
    vi.advanceTimersByTime(1)
  }
  expect(await t.query(api.audio.channel, args)).toEqual([])
  expect(
    await t.query(api.audio.playbackCaption, { ...args, sequence: 4 })
  ).toBeNull()
  expect(await t.query(api.audio.channel, { ...args, lang: "es" })).toEqual([])
  expect(await t.query(watch, { code: host.code })).toMatchObject({
    ended: true,
  })
})
