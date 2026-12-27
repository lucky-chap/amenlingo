import { test, expect } from "vitest"
import { faithDemos } from "../lib/faith-demos"
import { storm, neighbor } from "../lib/sermons"
import { sermonTitle } from "../lib/sermon-titles"

test("all prepared sermon titles switch languages without a translation service", () => {
  for (const sample of [
    ...faithDemos,
    storm,
    neighbor,
    { title: "Who's Carrying Your Corner?" },
  ]) {
    expect(sermonTitle(sample, "en")).toBe(sample.title)
    const translations = ["fr", "es"] as const
    expect(
      new Set([
        sample.title,
        ...translations.map((lang) => sermonTitle(sample, lang)),
      ]).size
    ).toBe(3)
  }
})
test("a missing title translation falls back independently", () => {
  const g = { title: "Hope", titles: { fr: "Espoir" } }
  expect(sermonTitle(g, "fr")).toBe("Espoir")
  expect(sermonTitle(g, "es")).toBe("Hope")
  expect(sermonTitle(g, "en")).toBe("Hope")
})
