export function parseGlossary(raw = "") {
  const seen = new Set<string>()
  if (raw.length > 5000)
    throw Error("Keep the glossary under 5,000 characters.")
  return raw
    .split("\n")
    .filter((line) => line.trim())
    .map((line, i) => {
      const fields = line.split("|").map((s) => s.trim())
      const [en, fr, es] = fields
      if (
        i >= 30 ||
        fields.length !== 3 ||
        fields.some(
          (s) => !s || s.length > 80 || /SBTERM|\d\s*[:：]\s*\d/i.test(s)
        ) ||
        seen.has(en.toLowerCase())
      )
        throw Error(
          "Use up to 30 unique English | French | Spanish rows, 1–80 characters per term, without verse numbers or SBTERM."
        )
      seen.add(en.toLowerCase())
      return { en, fr, es }
    })
    .sort((a, b) => b.en.length - a.en.length)
}

// Translate the surrounding sentence intact. Never publish a damaged placeholder.
export async function withTerms(
  en: string,
  lang: "fr" | "es",
  raw: string | undefined,
  translate: (s: string) => Promise<string>
) {
  const terms = parseGlossary(raw)
  if (!terms.length) return translate(en)
  const pattern = terms
    .map((t) => t.en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|")
  const values: string[] = []
  const masked = en.replace(
    new RegExp(
      "(?<![\\p{L}\\p{N}_])(?:" + pattern + ")(?![\\p{L}\\p{N}_])",
      "giu"
    ),
    (match) => {
      const term = terms.find((t) => t.en.toLowerCase() === match.toLowerCase())
      if (!term) return match
      return "SBTERM" + values.push(term[lang]) + "X"
    }
  )
  if (!values.length) return translate(en)
  if (/SBTERM/i.test(en)) throw Error("Ambiguous term")
  if (masked === "SBTERM1X") return values[0]
  const output = await translate(masked)
  const used = new Set<number>()
  const text = output.replace(/SBTERM(\d+)X/gi, (_, id) => {
    const index = Number(id) - 1
    if (!values[index] || used.has(index)) throw Error("Invalid term")
    used.add(index)
    return values[index]
  })
  if (used.size !== values.length || /SBTERM/i.test(text))
    throw Error("Missing term")
  return text
}
