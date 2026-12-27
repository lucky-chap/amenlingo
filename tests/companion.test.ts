import { test, expect } from "vitest"
import { studyThemes, recentRooms } from "../lib/companion"
import { connections, matches, readHistory, remember } from "../lib/companion"
const guide = (date: number, en = "Trust", fr = "Confiance") => ({
  title: "Service",
  date,
  lines: [{ sequence: 1, en, fr }],
})
test("links related excerpts in both directions and shows both in the selected language", () => {
  expect(
    connections(
      guide(10),
      [guide(10), guide(11), guide(2, "garden"), guide(1, "faith", "foi")],
      "fr"
    )
  ).toMatchObject([
    { date: 11, topic: "faith" },
    { date: 1, then: "foi", now: "Confiance" },
  ])
  expect(
    connections(
      guide(10, "the people are here"),
      [guide(1, "the people are there")],
      "en"
    )
  ).toEqual([])
})
test("topic questions return grounded results and respect translation availability", () => {
  expect(matches("What about faith?", guide(1).lines, "en")[0]).toMatchObject({
    text: "Trust",
    sequence: 1,
  })
  expect(matches("foi", guide(1).lines, "fr")).toHaveLength(1)
  expect(matches("fe", guide(1).lines, "es")).toEqual([])
  expect(matches("Jesus", guide(1, "Jesus").lines, "en")).toHaveLength(1)
  expect(matches("prayer", guide(1).lines, "en")).toEqual([])
})
test("bounds storage, replaces duplicates and rejects malformed content", () => {
  const all = Array.from({ length: 22 }, (_, i) => guide(i))
  const saved = remember(all, guide(5))
  expect(saved).toHaveLength(20)
  expect(saved.filter((g) => g.date === 5)).toHaveLength(1)
  expect(readHistory(JSON.stringify(saved))).toEqual(saved)
  expect(() => readHistory("[{}]")).toThrow()
})

test("recent links expire after six hours, saved notes remain readable", () => {
  const entry = { code: "ABC234", date: 100, title: "Guide", connected: true }
  const raw = JSON.stringify([entry, { ...entry, code: "../bad" }])
  expect(recentRooms(raw, 101)).toEqual([entry])
  expect(recentRooms(raw, 100 + 6 * 3600000)).toEqual([])
  const saved = { ...guide(100), code: entry.code, note: "Reflection" }
  expect(readHistory(JSON.stringify([saved]))).toEqual([saved])
})

test("fallback study themes use the language of the sermon and omit isolated filler", () => {
  expect(studyThemes(guide(1).lines, "fr")).toEqual(["confiance"])
  expect(studyThemes(guide(1, "This ordinary sermon").lines, "en")).toEqual([])
})
