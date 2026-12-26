import type { Caption, Language } from "./service"

// Keep a bounded chronological sample. Double the stride as the service grows.
export function sample(lines: Caption[], line: Caption) {
  let stride = 1
  while (Math.ceil(line.sequence / stride) > 15) stride *= 2
  return [...lines.filter((c) => (c.sequence - 1) % stride === 0), line]
}

export function highlights(lines: Caption[], lang: Language) {
  const words = (s: string) => new Set(s.toLowerCase().match(/\p{L}{4,}/gu))
  const freq = new Map<string, number>()
  for (const line of lines)
    for (const word of words(line.en)) freq.set(word, (freq.get(word) ?? 0) + 1)
  const seen = new Set<string>()
  return lines
    .flatMap((line) => {
      const text = line[lang]
      if (!text || seen.has(text)) return []
      seen.add(text)
      const tokens = [...words(line.en)]
      const score =
        tokens.reduce((n, w) => n + (freq.get(w) ?? 1) - 1, 0) /
        Math.sqrt(tokens.length || 1)
      return [{ text, sequence: line.sequence, score }]
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .sort((a, b) => a.sequence - b.sequence)
}
