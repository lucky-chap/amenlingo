import type { Caption, Language } from "./service"

export const historyKey = "sermonbridge.study.v1"
export type Guide = {
  note?: string
  code?: string
  title: string
  date: number
  lines: Caption[]
}
const groups = [
  "forgiveness forgive forgiven forgiving forgave mercy pardon pardonner pardonne perdón perdonar perdona misericordia",
  "faith foi fe trust believing believe confiance croire confiar confianza creer",
  "prayer pray prayed praying prière prier oración orar",
  "love loving loved amour aimer amor amar",
  "hope hoping espérance espoir esperanza",
  "peace paix paz",
  "generosity generous giving générosité generosidad",
  "patience patient paciencia",
  "grace grâce gracia",
  "fear afraid peur miedo",
  "gratitude thankful grateful reconnaissance gratitud",
].map((g) => g.split(" "))
const ignore = new Set(
  "the and you his her him she are for was but our has not can did how why who les des une que est pas sur par aux los las del con por una qué what where when which with will would could should about have this that these those from into your they them their there then were been just also said says sermon pastor today more than some here only very every because like does much amen nous vous dans pour avec sont cette comme plus tout notre votre mais quelle quelles comment sobre para como este esta esto todos cuando nuestro porque dijo cómo".split(
    " "
  )
)
function terms(text: string) {
  const result = new Map<string, string>()
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    const group = groups.find((g) => g.includes(word))
    if (group || (word.length >= 3 && !ignore.has(word)))
      result.set(group?.[0] ?? word, word)
  }
  return result
}

export function studyThemes(lines: Caption[], lang: Language) {
  const counts = new Map<string, { word: string; score: number }>()
  for (const line of lines) {
    for (const [key, word] of terms(line[lang] ?? line.en)) {
      const score = (counts.get(key)?.score ?? 0) + 1
      counts.set(key, { word, score })
    }
  }
  return [...counts.entries()]
    .filter(
      ([key, item]) =>
        item.score > 1 || groups.some((group) => group[0] === key)
    )
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 3)
    .map(([, item]) => item.word)
}

export function matches(query: string, lines: Caption[], lang: Language) {
  const keys = terms(query)
  return lines
    .flatMap((line) => {
      const text = line[lang]
      if (!text) return []
      const common = [...terms(text)].filter(([key]) => keys.has(key))
      const score = common.reduce(
        (n, [key]) => n + (groups.some((g) => g[0] === key) ? 3 : 1),
        0
      )
      return score
        ? [
            {
              text,
              sequence: line.sequence,
              score,
              words: common.map(([, word]) => word),
            },
          ]
        : []
    })
    .sort((a, b) => b.score - a.score)
}

export function connections(current: Guide, history: Guide[], lang: Language) {
  const indexed = current.lines.map((line) => ({ line, keys: terms(line.en) }))
  return history
    .filter((g) =>
      current.code && g.code ? g.code !== current.code : g.date !== current.date
    )
    .flatMap((g) => {
      const pairs = g.lines.flatMap((old) => {
        const keys = terms(old.en)
        return indexed.flatMap(({ line, keys: now }) => {
          const common = [...keys.keys()].filter(
            (k) => now.has(k) && !["god", "lord", "jesus", "christ"].includes(k)
          )
          if (
            common.length < 2 &&
            !common.some((k) => groups.some((group) => group[0] === k))
          )
            return []
          const language = line[lang] && old[lang] ? lang : "en"
          return [
            {
              code: g.code,
              title: g.title,
              date: g.date,
              relatedLine: old,
              currentLine: line,
              thenSequence: old.sequence,
              nowSequence: line.sequence,
              then: old[language],
              now: line[language],
              language,
              score: common.length,
              topic: common.join(", "),
            },
          ]
        })
      })
      return pairs.sort((a, b) => b.score - a.score).slice(0, 1)
    })
    .sort((a, b) => b.score - a.score || b.date - a.date)
}

export function remember(history: Guide[], guide: Guide) {
  return [guide, ...history.filter((g) => g.date !== guide.date)].slice(0, 20)
}

export function readHistory(raw: string | null): Guide[] {
  const data = JSON.parse(raw ?? "[]")
  if (
    !Array.isArray(data) ||
    data.length > 20 ||
    !data.every(
      (g) =>
        g &&
        typeof g.title === "string" &&
        (g.note === undefined || typeof g.note === "string") &&
        (g.code === undefined || validCode(g.code)) &&
        Number.isFinite(g.date) &&
        Array.isArray(g.lines) &&
        g.lines.length <= 21 &&
        g.lines.every(
          (c: Caption) =>
            c &&
            Number.isFinite(c.sequence) &&
            typeof c.en === "string" &&
            [c.fr, c.es].every((s) => s === undefined || typeof s === "string")
        )
    )
  )
    throw Error()
  return data
}

function validCode(code: unknown) {
  return typeof code === "string" && /^[A-HJ-NP-Z2-9]{6}$/.test(code)
}

export const recentKey = "sermonbridge.recent.v1"
export type Recent = {
  code: string
  title: string
  date: number
  connected: boolean
}
export function recentRooms(raw: string | null, now = Date.now()): Recent[] {
  const data = JSON.parse(raw ?? "[]")
  if (!Array.isArray(data)) return []
  return data
    .filter(
      (r) =>
        validCode(r?.code) &&
        typeof r.title === "string" &&
        Number.isFinite(r.date) &&
        r.date + 6 * 3600000 > now &&
        typeof r.connected === "boolean"
    )
    .slice(0, 20)
}

// A common token lets a multilingual search find an English-only caption.
export function searchTerms(text: string) {
  return [...terms(text).keys()].slice(0, 8)
}
export function searchable(line: Caption) {
  const text = [line.en, line.fr, line.es].filter(Boolean).join(" ")
  return (
    text +
    " " +
    [...terms(text).keys()]
      .filter((key) => groups.some((g) => g[0] === key))
      .join(" ")
  )
}
export function concepts(text: string) {
  return [...terms(text).keys()].filter((key) =>
    groups.some((group) => group[0] === key)
  )
}
