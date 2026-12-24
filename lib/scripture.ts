import books from "./books.json"
import type { Caption, Language } from "./service"

const names = new Map(books.map((book, i) => [book.en.toLowerCase(), i]))
names.set("psalm", 18)
names.set("song of solomon", 21)
names.set("revelations", 65)

const numbers = new Map<string, number>()
const units =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " "
  )
units.forEach((word, i) => numbers.set(word, i))
for (const [i, tens] of "twenty thirty forty fifty sixty seventy eighty ninety"
  .split(" ")
  .entries()) {
  for (let j = 0; j < 10; j++)
    numbers.set(tens + (j ? " " + units[j] : ""), (i + 2) * 10 + j)
}
for (let i = 0; i <= 76; i++) {
  const suffix = [...numbers].find(([, n]) => n === i)?.[0]
  numbers.set("one hundred" + (i ? " " + suffix : ""), 100 + i)
}
const number =
  "(\\d{1,3}|" +
  [...numbers.keys()].sort((a, b) => b.length - a.length).join("|") +
  ")\\b"
const value = (s: string) => numbers.get(s) ?? Number(s)
// Accept spoken chapter and verse pairs, but avoid lone numbers after names.
const reference = new RegExp(
  "\\b(" +
    [...names.keys()].join("|") +
    ") +(?:(chapter) +)?" +
    number +
    "(?:(?: *: *| +(?:(?:and +)?(?:from +)?verses? +)?)" +
    number +
    "(?: *(?:-|–|—|through +|to +) *" +
    number +
    ")?)?|\\bverses? +" +
    number +
    "(?: *(?:-|–|—|through +|to +) *" +
    number +
    ")?",
  "g"
)

export function passages(captions: Caption[], through: number) {
  const text = captions
    .filter((c) => c.sequence <= through)
    .map((c) => c.en)
    .join(" ")
    .toLowerCase()
    .replace(/\b(first|1st|second|2nd|third|3rd)\b/g, (word) =>
      /^(first|1)/.test(word) ? "1" : /^(second|2)/.test(word) ? "2" : "3"
    )
    .replace(/([a-z])-([a-z])/g, "$1 $2")
    .replace(/hundred and /g, "hundred ")
    .replace(/\bverses? +number +/g, "verse ")
    .replace(/[,.\s]+/g, " ")
  const found = new Map<string, Passage>()
  let context: { book: number; chapter: number; offset: number } | undefined
  for (const match of text.matchAll(reference)) {
    const [raw, name, marker, ch, verse, range, next, nextEnd] = match
    const offset = match.index + raw.length
    if (name) {
      context = undefined
      if (!marker && !verse && name !== "psalm" && name !== "psalms") continue
      context = { book: names.get(name)!, chapter: value(ch), offset }
    } else {
      if (
        !context ||
        !/^ (?:and |then )?$/.test(text.slice(context.offset, match.index))
      )
        continue
      context.offset = offset
    }
    const { book, chapter } = context
    const v = verse ?? next
    const end = range ?? nextEnd
    const count = books[book].verses[chapter - 1]
    const start = v ? value(v) : 1
    const last = end ? value(end) : v ? start : count
    if (!count || start < 1 || last < start || last > count) {
      context = undefined
      continue
    }
    const location =
      String(chapter) +
      (v ? ":" + start + (last > start ? "–" + last : "") : "")
    const id = book + "/" + location
    found.delete(id)
    found.set(id, { id, book, chapter, start, last, location })
  }
  return [...found.values()].reverse()
}

export type Passage = {
  id: string
  book: number
  chapter: number
  start: number
  last: number
  location: string
}
export function label(p: Passage, lang: Language) {
  return books[p.book][lang] + " " + p.location
}
export const editions: Record<Language, Record<string, string>> = {
  en: {
    kjv: "King James Version",
    asv: "American Standard Version",
    web: "World English Bible",
    ylt: "Young’s Literal Translation",
  },
  fr: { ls1910: "Louis Segond 1910", darby: "Darby", martin: "Martin 1744" },
  es: { valera: "Reina-Valera 1909", sse: "Sagradas Escrituras 1569" },
}
export const defaults = { en: "kjv", fr: "ls1910", es: "valera" }
export function editionFor(
  lang: Language,
  preference?: string | null,
  service?: string
) {
  for (const id of [preference, service])
    if (id && Object.hasOwn(editions[lang], id)) return id
  return defaults[lang]
}

export function parsePin(input: string) {
  const text = input.trim().replace(/[–—]/g, "-")
  const match = text.match(/^(.+?) +(\d{1,3})(?::(\d{1,3})(?:-(\d{1,3}))?)?$/)
  if (!match || !names.has(match[1].toLowerCase())) return
  const [, name, ch, v, end] = match
  return passages(
    [
      {
        sequence: 1,
        en:
          name + " chapter " + ch + (v ? ":" + v + (end ? "-" + end : "") : ""),
      },
    ],
    1
  )[0]
}

export function selectVerses(
  data: {
    abbreviation: string
    book_nr: number
    chapter: number
    verses: { verse: number; text: string }[]
  },
  p: Pick<Passage, "book" | "chapter" | "start" | "last">,
  lang: Language,
  edition = defaults[lang]
) {
  if (
    data.abbreviation !== edition ||
    editionFor(lang, edition) !== edition ||
    data.book_nr !== p.book + 1 ||
    data.chapter !== p.chapter
  )
    throw Error("Unexpected chapter")
  const verses = data.verses.filter(
    (v) => v.verse >= p.start && v.verse <= p.last
  )
  if (
    verses.length !== p.last - p.start + 1 ||
    verses.some(
      (v, i) =>
        v.verse !== p.start + i || typeof v.text !== "string" || !v.text.trim()
    )
  )
    throw Error("Incomplete passage")
  return verses
}
