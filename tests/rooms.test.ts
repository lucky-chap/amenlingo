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
