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
