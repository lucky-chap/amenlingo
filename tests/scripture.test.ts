import { editionFor } from "../lib/scripture"
import { expect, test } from "vitest"
import { passages, label, selectVerses } from "../lib/scripture"
import { storm } from "../lib/sermons"

function detect(...lines: string[]) {
  return passages(
    lines.map((en, i) => ({ sequence: i + 1, en })),
    lines.length
  )
}

test("sample reading follows playback and localizes the same range", () => {
  expect(passages(storm.captions, 3)).toEqual([])
  const [p] = passages(storm.captions, 4)
  expect(label(p, "fr")).toBe("Marc 4:35–41")
  expect(label(p, "es")).toBe("Marcos 4:35–41")
})
test("spoken numbers across turns, numbered books and repeated references", () => {
  expect(
    detect(
      "John chapter three,",
      "verse sixteen. First Corinthians 13:4-7.",
      "John 3:16"
    ).map((p) => label(p, "en"))
  ).toEqual(["John 3:16", "1 Corinthians 13:4–7"])
  expect(label(detect("John chapter three,", "verse sixteen")[0], "en")).toBe(
    "John 3:16"
  )
  expect(
    label(
      detect("Psalm one hundred and nineteen verse one hundred seventy-six")[0],
      "fr"
    )
  ).toBe("Psaumes 119:176")
})
test("reject ordinary names and impossible references", () => {
  expect(
    detect("Mark 2 items. John 3:37. John 3:16-12. Genesis 51:1. Luke 0:1.")
  ).toEqual([])
})
test("only display complete matching verses in the requested edition", () => {
  const [p] = detect("John 3:16")
  const data = {
    book_nr: 43,
    chapter: 3,
    abbreviation: "kjv",
    verses: [
      { verse: 15, text: "a" },
      { verse: 16, text: "b" },
    ],
  }
  expect(selectVerses(data, p, "en")).toEqual([data.verses[1]])
  expect(() => selectVerses(data, p, "fr")).toThrow()
  expect(() => selectVerses({ ...data, verses: [] }, p, "en")).toThrow()
})

test("personal choices override service defaults only in the same language", () => {
  expect(editionFor("en", "web", "asv")).toBe("web")
  expect(editionFor("fr", "web", "martin")).toBe("martin")
  expect(editionFor("es", "constructor", "bad")).toBe("valera")
  expect(detect("For God so loved the world")).toEqual([])
})

test("spoken pairs and verse number prompts survive caption boundaries", () => {
  expect(
    detect(
      "John three",
      "sixteen. Romans 8 28. Mark chapter four from verse number five through seven"
    ).map((p) => label(p, "fr"))
  ).toEqual(["Marc 4:5–7", "Romains 8:28", "Jean 3:16"])
})

test("immediate verse follow-ups use the last valid chapter only", () => {
  expect(
    detect(
      "John 3:16",
      "and verse seventeen. Verse 20 to 21. Another topic. Verse 22."
    ).map((p) => p.location)
  ).toEqual(["3:20–21", "3:17", "3:16"])
})
