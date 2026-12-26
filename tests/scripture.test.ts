import { editionFor, previewEnd, sharedPassage } from "../lib/scripture"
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
    abbreviation: "web",
    verses: Array.from({ length: 36 }, (_, i) => ({
      verse: i + 1,
      text: "fixture",
    })),
  }
  expect(selectVerses(data, p, "en")).toEqual([data.verses[15]])
  expect(() => selectVerses(data, p, "fr")).toThrow()
  expect(() => selectVerses({ ...data, verses: [] }, p, "en")).toThrow()
})

test("personal choices override service defaults only in the same language", () => {
  expect(editionFor("en", "web", "asv")).toBe("web")
  expect(editionFor("fr", "web", "martin")).toBe("martin")
  expect(editionFor("es", "constructor", "bad")).toBe("sse")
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

import books from "../lib/books.json"
import { aliases } from "../lib/book-aliases"
import { scan, type Cursor } from "../lib/scripture"
import { decodeReference, topic } from "../lib/reference-packet"

test.each(books)(
  "validates $en and its abbreviations against real bounds",
  (book) => {
    const ch = book.verses.length
    const verse = book.verses[ch - 1]
    const prefix = book.en.match(/^\d /)?.[0] ?? ""
    for (const name of [
      book.en,
      ...aliases[book.en.slice(prefix.length)]
        .split(" ")
        .map((a) => prefix + a + "."),
    ]) {
      expect(
        detect(name + " " + ch + ":" + verse).map((p) => label(p, "en"))
      ).toEqual([book.en + " " + ch + ":" + verse])
    }
    expect(detect(book.en + " " + ch + ":" + (verse + 1))).toEqual([])
    expect(detect(book.en + " " + (ch + 1) + ":1")).toEqual([])
  }
)
test.each([
  ["First Corinthians 1:2", "1 Corinthians 1:2"],
  ["1 Corinthians 1:2", "1 Corinthians 1:2"],
  ["one Corinthians one two", "1 Corinthians 1:2"],
  ["Second Timothy chapter three verse sixteen", "2 Timothy 3:16"],
  ["III John 1:2", "3 John 1:2"],
  ["Axe chapter 2 verse 3", "Acts 2:3"],
  ["Mathew 3:2", "Matthew 3:2"],
  ["Psalm one hundred and nineteen", "Psalms 119"],
  ["the third chapter of John", "John 3"],
  ["Romans chapter eight starting from verse twenty-eight", "Romans 8:28"],
  ["John 3:16. Chapter four", "John 4"],
  ["John 4:1. Chapter three, verse sixteen", "John 3:16"],
  ["John 3:16. The next verse", "John 3:17"],
  ["John 3:16. Back to verse 2", "John 3:2"],
  ["John 3:16. Verses 1 to 8", "John 3:1–8"],
])("%s", (line, want) => expect(label(detect(line)[0], "en")).toBe(want))
test.each([
  "John the person",
  "Mark my words",
  "the job",
  "three acts",
  "chapter three verse sixteen",
  "the next verse",
  "John three",
  "John 3:16–40",
  "John 3:16 or 17",
  "John 3:16-",
  "John 3:16:4",
  "John 3:0",
  "John three people",
  "John 3:16.5",
  "John 3:16 or Romans 8:28",
  "John three sixteen people",
  "the job 2 3 days",
  "Mark 2 3 items",
  "John 3:16-4:1",
])("ignores %s", (line) => expect(detect(line)).toEqual([]))
test("lists do not invent the intervening verses", () => {
  expect(
    detect("John chapter three verses 3 and 5").map((p) => p.location)
  ).toEqual(["3:5", "3:3"])
  expect(detect("John chapter three verses 3 and 59")).toEqual([])
  expect(detect("John 3:36. Next verse").map((p) => p.location)).toEqual([
    "3:36",
  ])
})
function stream(...lines: string[]) {
  let cursor: Cursor = {}
  return lines.map((line) => {
    const r = scan(line, cursor, true)
    cursor = r.cursor
    return r.found.map((p) => label(p, "en"))
  })
}
test("live partial turns wait for the complete number", () => {
  expect(stream("John", "three...", "thirty", "six")).toEqual([
    [],
    [],
    [],
    ["John 3:36"],
  ])
  expect(
    stream(
      "John chapter",
      "three",
      "verse sixteen",
      "verse 17",
      "the next verse",
      "back to verse 2"
    )
  ).toEqual([[], [], ["John 3:16"], ["John 3:17"], ["John 3:18"], ["John 3:2"]])
  expect(
    stream("First", "Corinthians thirteen", "verses four through", "seven")
  ).toEqual([[], [], [], ["1 Corinthians 13:4–7"]])
  expect(stream("John 3:16", "Genesis 99:1", "verse 2")).toEqual([
    ["John 3:16"],
    [],
    [],
  ])
})
test("only canonical references from the pastor reach the reader", () => {
  const message = { revision: 3, references: ["John 3:16"], turn: 2 }
  const encode = (value: unknown) =>
    new TextEncoder().encode(JSON.stringify(value))
  expect(decodeReference(encode(message), "pastor", topic)).toEqual(message)
  expect(decodeReference(encode(message), "guest", topic)).toBeUndefined()
  expect(decodeReference(encode(message), "pastor", "chat")).toBeUndefined()
  expect(
    decodeReference(
      encode({ ...message, references: ["John 3:37"] }),
      "pastor",
      topic
    )
  ).toBeUndefined()
})
test("a numbered book can follow a complete citation", () => {
  expect(
    detect("John 3:16. First Corinthians 13:4").map((p) => label(p, "en"))
  ).toEqual(["1 Corinthians 13:4", "John 3:16"])
  expect(
    detect("John 3:16 and 1 Peter 2:1").map((p) => label(p, "en"))
  ).toEqual(["1 Peter 2:1", "John 3:16"])
})

import { referenceHint } from "../lib/scripture"
test("host gets bounds and incomplete reference hints while invalid passages stay hidden", () => {
  const hint = (...lines: string[]) =>
    referenceHint({
      title: "Test",
      ended: false,
      captions: lines.map((en, i) => ({ en, sequence: i + 1 })),
    })
  expect(hint("Genesis chapter 1 verse 33")).toContain(
    "Genesis 1 has verses 1–31"
  )
  expect(hint("Genesis 51:1")).toContain("chapters 1–50")
  expect(hint("Genesis chapter two verse")).toContain("incomplete")
  expect(hint("Genesis chapter two", "verse three")).toBe("")
  expect(hint("Mark my words")).toBe("")
  expect(hint("John the person")).toBe("")
  expect(stream("Genesis chapter 1 verse 33")).toEqual([[]])
})

test("preview only chapter mentions, preserving short chapters and explicit ranges", () => {
  expect(previewEnd(detect("John chapter three")[0])).toBe(3)
  expect(previewEnd(detect("Psalm 117")[0])).toBe(2)
  expect(previewEnd(detect("John 3:1-16")[0])).toBe(16)
  expect(previewEnd(detect("John 3:16")[0])).toBe(16)
})

test("guide links identify overlapping chapter and verse references", () => {
  const overlap = sharedPassage(["John 3", "Genesis 2:15-18"])
  expect(overlap("John 3:16")).toBe("John 3:16")
  expect(overlap("Genesis 2:17-20")).toBe("Genesis 2:17–18")
  expect(overlap("Genesis 2:19")).toBeUndefined()
})
