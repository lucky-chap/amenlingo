import { aliases, variants } from "./book-aliases"
import books from "./books.json"
import type { Caption, Language, Room } from "./service"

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
const guarded = new Set<string>()
books.forEach(({ en }, index) => {
  const prefix = en.match(/^[123] /)?.[0] ?? ""
  const root = en.slice(prefix.length)
  for (const alias of [
    ...(aliases[root]?.split(" ") ?? []),
    ...(variants[root] ?? []),
  ]) {
    const key = prefix + alias
    if (names.has(key) && names.get(key) !== index)
      throw Error("Ambiguous book alias " + key)
    guarded.add(key)
    names.set(key, index)
  }
})
const bookPattern = [...names.keys()]
  .sort((a, b) => b.length - a.length)
  .join("|")
const numberedBook = new RegExp(
  "^ (?:" +
    bookPattern
      .split("|")
      .filter((name) => /^[123] /.test(name))
      .join("|") +
    ")\\b"
)
const marker = new RegExp(
  "\\b(" + bookPattern + "|chapter|verses?|(?:the )?next verse)\\b",
  "g"
)
const spoken = new RegExp(
  "\\b(?:" +
    [...numbers.keys()].sort((a, b) => b.length - a.length).join("|") +
    ")\\b",
  "g"
)
function normalize(input: string) {
  return input
    .toLowerCase()
    .replace(
      /\b(first|1st|second|2nd|third|3rd|iii|ii|i)\b(?=\s+(?:sam|king|chr|cor|th|tim|pet|jn|john|kgs|sm|sa|ki|co|ti|pe|pt|jhn|joh))/g,
      (w) =>
        /^(first|1|i$)/.test(w) ? "1" : /^(second|2|ii$)/.test(w) ? "2" : "3"
    )
    .replace(/\b([123])(?=[a-z])/g, "$1 ")
    .replace(/([a-z])-([a-z])/g, "$1 $2")
    .replace(/hundred and /g, "hundred ")
    .replace(/\b(chapter|verses?) +number +/g, "$1 ")
    .replace(
      /\b(?:the )?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) chapter of ([a-z]+)\b/g,
      (_, n, b) =>
        b +
        " chapter " +
        ("first second third fourth fifth sixth seventh eighth ninth tenth"
          .split(" ")
          .indexOf(n) +
          1)
    )
    .replace(/[;,.\s]+/g, " ")
    .trim()
    .replace(spoken, (w) => String(numbers.get(w)))
}
function checked(
  book: number,
  chapter: number,
  v?: number,
  end?: number
): Passage | undefined {
  const count = books[book]?.verses[chapter - 1]
  const start = v ?? 1,
    last = end ?? v ?? count
  if (!count || start < 1 || last < start || last > count) return
  const location =
    String(chapter) + (v ? ":" + start + (last > start ? "–" + last : "") : "")
  return { book, chapter, start, last, location, id: book + "/" + location }
}
export const settleMs = 1800
export type Cursor = { context?: string; tail?: string }
export function scan(input: string, state: Cursor = {}, live = false) {
  const source = ((state.tail ?? "") + " " + input).trim()
  const text = normalize(source)
  let context = parsePin(state.context ?? "")
  const found: Passage[] = []
  let issue = ""
  let end = 0,
    tail = ""
  marker.lastIndex = 0
  for (let m = marker.exec(text); m; m = marker.exec(text)) {
    const key = m[1],
      named = names.get(key),
      next = key.endsWith("next verse")
    const gap = text.slice(end, m.index).trim()
    if (
      named === undefined &&
      !/^(?:(?:and|then|now|back|go|to|the|please|read|look|at|from|let us|somebody|turn|in|down|skip) *)*$/.test(
        gap
      )
    )
      context = undefined
    if (named !== undefined) {
      if (
        guarded.has(key) &&
        !/^ (?:chapter|\d+\b)/.test(text.slice(marker.lastIndex))
      )
        continue
      context = undefined
    }
    const book = named ?? context?.book
    if (book === undefined) continue
    const rest = text.slice(marker.lastIndex)
    const chapterMode = named !== undefined || key === "chapter"
    const head = chapterMode ? /^ (chapter )?(\d+)\b/.exec(rest) : null
    if (chapterMode && !head) {
      if (/^ *(?:chapter *)?$/.test(rest)) tail = text.slice(m.index)
      continue
    }
    const chapter = head ? Number(head[2]) : context!.chapter
    const after = rest.slice(head?.[0].length ?? 0)
    const sep = chapterMode
      ? /^( *: *| (?:(?:and )?(?:starting |beginning )?(?:from |at )?verses? )?)(\d+)\b/.exec(
          after
        )
      : /^ (\d+)\b/.exec(after)
    if (guarded.has(key) && !head?.[1] && !sep?.[1]?.trim()) {
      if (!after || /^ *(?::|verses?)$/.test(after)) tail = text.slice(m.index)
      continue
    }
    let v = next
      ? context!.last + 1
      : sep
        ? Number(sep[chapterMode ? 2 : 1])
        : undefined
    let pos =
      marker.lastIndex +
      (head?.[0].length ?? 0) +
      (next ? 0 : (sep?.[0].length ?? 0))
    if (v === undefined) {
      if (
        !after ||
        /^ *(?::|(?:starting |beginning )?(?:from |at )?verses?) *$/.test(after)
      ) {
        if (
          !chapterMode ||
          after ||
          (!head?.[1] && named !== undefined && !/^psalms?$/.test(key)) ||
          live
        ) {
          tail = text.slice(m.index)
          break
        }
      }
      if (
        !chapterMode ||
        (!head?.[1] && named !== undefined && !/^psalms?$/.test(key))
      )
        continue
    }
    const group: Passage[] = []
    let invalid = false
    for (;;) {
      const range =
        v !== undefined
          ? /^ *(?:[-–—]|through |to |thru *) *(\d+)\b/.exec(text.slice(pos))
          : null
      if (range) pos += range[0].length
      const p = checked(book, chapter, v, range ? Number(range[1]) : undefined)
      if (!p) {
        invalid = true
        const name = books[book].en
        const counts = books[book].verses
        const limit = counts[chapter - 1]
        issue = !limit
          ? `${name} has chapters 1–${counts.length}.`
          : range && Number(range[1]) < (v ?? 1)
            ? "The verse range runs backwards."
            : `${name} ${chapter} has verses 1–${limit}.`
      } else group.push(p)
      const more =
        v !== undefined && !numberedBook.test(text.slice(pos + 4))
          ? /^ and (\d+)\b/.exec(text.slice(pos))
          : null
      if (!more) break
      v = Number(more[1])
      pos += more[0].length
    }
    marker.lastIndex = end = pos
    const suffix = text.slice(pos)
    if (
      /^ *(?:[-–—:]|to|through|thru|and) *$/.test(suffix) ||
      (live &&
        !suffix &&
        /\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)[., ]*$/i.test(
          source
        ))
    ) {
      tail = text.slice(m.index)
      break
    }
    const alternative = /^ or\b/.test(suffix) || /\bor$/.test(gap)
    const ordinary =
      sep?.[1] === " " &&
      (/^ (?:days?|items?|people|years?|times?|hours?|minutes?|dollars?|things?|men|women|children)\b/.test(
        suffix
      ) ||
        (key === "job" && /\bthe$/.test(gap)))
    if (
      invalid ||
      alternative ||
      ordinary ||
      (/^ *(?:[-–—:]|\d)/.test(suffix) && !numberedBook.test(suffix))
    ) {
      if (ordinary) issue = ""
      else if (alternative)
        issue = "Two possible references. Repeat the intended one."
      context = undefined
      continue
    }
    issue = ""
    found.push(...group)
    context = group.at(-1)
  }
  if (!tail) {
    const remainder = text.slice(end).trim()
    if (/^(?:[123]|first|second|third|the next|next)$/.test(remainder))
      tail = remainder
    else if (remainder && !/^(and|then|now|back to|read)$/.test(remainder))
      context = undefined
  }
  // Retain original words for unfinished compound numbers.
  if (tail) {
    const words = source.split(/\s+/)
    for (let i = words.length - 1; i >= 0; i--) {
      const part = words.slice(i).join(" ")
      if (part.length > 180) break
      if (normalize(part) === tail) {
        tail = part
        break
      }
    }
  }
  const cursor: Cursor = {}
  if (context) cursor.context = label(context, "en")
  if (tail && tail.length <= 180) cursor.tail = tail
  return { found, cursor, issue }
}
export function passages(captions: Caption[], through: number) {
  const found = new Map<string, Passage>()
  for (const p of scan(
    captions
      .filter((c) => c.sequence <= through)
      .map((c) => c.en)
      .join(" ")
  ).found) {
    found.delete(p.id)
    found.set(p.id, p)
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
export function previewEnd(p: Passage) {
  return p.location === String(p.chapter) ? Math.min(3, p.last) : p.last
}

export function label(p: Passage, lang: Language) {
  return books[p.book][lang] + " " + p.location
}
export const editions: Record<Language, Record<string, string>> = {
  en: {
    asv: "American Standard Version",
    web: "World English Bible",
    ylt: "Young’s Literal Translation",
  },
  fr: { darby: "Darby", martin: "Martin 1744" },
  es: { rv1858: "Reina-Valera (rv1858)", sse: "Reina-Valera 1865 (SSE)" },
}
export const defaults = { en: "web", fr: "darby", es: "sse" }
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
  return checked(
    names.get(name.toLowerCase())!,
    Number(ch),
    v ? Number(v) : undefined,
    end ? Number(end) : undefined
  )
}

// Index a guide once, then compare each earlier service by chapter and verse span.
export function sharedPassage(
  references: string[]
): (name: string) => string | undefined {
  const chapters = new Map<string, Passage[]>()
  for (const name of references) {
    const p = parsePin(name)
    if (!p) continue
    const key = p.book + "." + p.chapter
    const rows = chapters.get(key) ?? []
    rows.push(p)
    chapters.set(key, rows)
  }
  return (name: string) => {
    const other = parsePin(name)
    if (!other) return
    for (const p of chapters.get(other.book + "." + other.chapter) ?? []) {
      const start = Math.max(p.start, other.start),
        last = Math.min(p.last, other.last)
      if (start > last) continue
      if (start === p.start && last === p.last) return label(p, "en")
      if (start === other.start && last === other.last)
        return label(other, "en")
      return label(checked(p.book, p.chapter, start, last)!, "en")
    }
  }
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
  // Reject chapters with a different numbering scheme, even for a single verse.
  if (
    data.verses.length !== books[p.book].verses[p.chapter - 1] ||
    data.verses.some((v, i) => v.verse !== i + 1)
  )
    throw Error("Chapter numbering differs")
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

// Older room functions publish captions without a detector revision. Only
// replay those rooms. Replaying a moderated room would resurrect dismissals.
export function serviceReferences(room: Room, through?: number) {
  const names = (room.earlierReferences ?? []).filter(
    (_, i) => !through || (room.referenceTurns?.[i] ?? 0) <= through
  )
  if (room.referenceRevision !== undefined) return names
  const history = new Set(names)
  let cursor: Cursor = {}
  for (const caption of room.captions) {
    if (through && caption.sequence > through) break
    const { found, cursor: next } = scan(caption.en, cursor, true)
    cursor = next
    for (const p of found) {
      const name = label(p, "en")
      history.delete(name)
      history.add(name)
    }
  }
  return [...history]
}

// Diagnostic hints are derived on the host only. Never publish candidate text.
export function referenceHint(room: Room) {
  let cursor: Cursor = {}
  let issue = ""
  for (const caption of room.captions) {
    const result = scan(caption.en, cursor, true)
    cursor = result.cursor
    issue = result.issue
  }
  if (issue) return "Scripture not shown. " + issue
  if (
    cursor.tail &&
    /\b(?:chapter|verses?|[0-9]+)\b/.test(normalize(cursor.tail)) &&
    !/^\d+$/.test(normalize(cursor.tail))
  ) {
    const latest = room.captions.at(-1)?.sequence
    if (room.referenceTurns?.at(-1) === latest && scan("", cursor).found.length)
      return ""
    return "Scripture incomplete. Waiting for the rest of the reference."
  }
  return ""
}
