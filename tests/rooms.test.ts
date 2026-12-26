/// <reference types="vite/client" />
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { convexTest } from "convex-test"
import rateLimiter from "@convex-dev/rate-limiter/test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"

const modules = import.meta.glob("../convex/**/*.ts")
const { create, watch, publish, end } = api.rooms

function setup() {
  const t = convexTest(schema, modules)
  rateLimiter.register(t)
  return t
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

test("the join code reveals only public data, even after a caption", async () => {
  const t = setup()
  const host = await t.mutation(create, { title: "  Welcome  " })
  expect(host.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  const other = await t.mutation(create, { title: "Other" })
  const words = { en: "Peace", fr: "Paix", es: "Paz" }
  await t.mutation(publish, { ...host, ...words })
  expect(await t.query(watch, { code: host.code })).toEqual({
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
  const t = setup()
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
  const t = setup()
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
  const t = setup()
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
  const t = setup()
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
  const t = setup()
  const host = await t.mutation(create, { title: "Morning" })
  const other = await t.mutation(create, { title: "Evening" })
  for (let i = 0; i < 10; i++) await t.mutation(publish, { ...host, en: "Hi" })
  await expect(t.mutation(publish, { ...host, en: "Hi" })).rejects.toThrow(
    /quickly/
  )
  await t.mutation(publish, { ...other, en: "Hi" })
})

test("only the active host can share valid Bible defaults and pin or clear a passage", async () => {
  const t = setup()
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
  const t = setup()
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
  const t = setup()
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
  const t = setup()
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
  const t = setup()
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
  const t = setup()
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
  const t = setup()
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
  const t = setup()
  for (const glossary of ["a|b", "a|b|c\nA|d|e", "a|b|3:16", "a| |c"])
    await expect(t.mutation(create, { title: "A", glossary })).rejects.toThrow(
      /unique English/
    )
})

test("only the host can curate five teachings and release them after the service", async () => {
  const t = setup()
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
    const t = setup()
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
      "https://api.supermemory.ai/ns/test-series/search",
      "https://api.supermemory.ai/ns/test-series/document",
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
    const t = setup()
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
    const t = setup()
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
  const t = setup()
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
test("study writing uses the service sample, retains all sections and survives provider errors", async () => {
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
              : JSON.stringify(parts),
          },
        },
      ],
    })
  })
  vi.stubGlobal("fetch", request)
  try {
    const t = setup()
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
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

test("connections compare the earlier study and practice without copying captions into the preview", async () => {
  const t = setup()
  const id = await t.run(async (ctx) => {
    const shared = {
      guide: [{ sequence: 1, en: "Faith and trust" }],
      earlierReferences: ["John 3:16"],
    }
    await ctx.db.insert("guides", {
      ...shared,
      title: "Older",
      date: 1,
      study: {
        en: ["Teaching", "Reasoning", "Context", "Action", "Questions"],
        fr: ["Idée", "Argument", "Contexte", "Application", "Questions"],
      },
    })
    return ctx.db.insert("guides", {
      ...shared,
      title: "Later",
      date: 2,
      earlierReferences: ["John 3"],
    })
  })
  const guide = await t.query(api.study.detail, { id })
  expect(guide?.links[0]).toMatchObject({
    title: "Older",
    shared: ["John 3:16"],
    theme: "trust",
    preview: {
      en: { teaching: "Teaching", practice: "Action" },
      fr: { teaching: "Idée", practice: "Application" },
    },
  })
  expect(guide?.links[0].preview.es.teaching).toBeUndefined()
})
