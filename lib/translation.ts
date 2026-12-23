import type { Words } from "./service"

type Translator = {
  translate: (text: string, options: { signal: AbortSignal }) => Promise<string>
  destroy: () => void
}
type Factory = {
  create: (options: {
    sourceLanguage: "en"
    targetLanguage: "fr" | "es"
    signal: AbortSignal
  }) => Promise<Translator>
}

export async function loadTranslators(signal: AbortSignal) {
  const factory = (window as Window & { Translator?: Factory }).Translator
  if (!factory) throw new Error("Browser translation unavailable")
  const [fr, es] = await Promise.allSettled(
    (["fr", "es"] as const).map((targetLanguage) =>
      factory.create({ sourceLanguage: "en", targetLanguage, signal })
    )
  )
  if (
    !signal.aborted &&
    fr.status === "fulfilled" &&
    es.status === "fulfilled"
  ) {
    return { fr: fr.value, es: es.value }
  }
  if (fr.status === "fulfilled") fr.value.destroy()
  if (es.status === "fulfilled") es.value.destroy()
  throw new Error("Could not prepare language packs")
}

export type Translators = Awaited<ReturnType<typeof loadTranslators>>

// A single missing language must never block the other two.
export async function translate(
  words: Words,
  translators: Translators
): Promise<Words> {
  const result = { ...words }
  await Promise.all(
    (["fr", "es"] as const).map(async (lang) => {
      if (words[lang]?.trim()) return
      try {
        const text = await translators[lang].translate(words.en, {
          signal: AbortSignal.timeout(7000),
        })
        if (text.trim() && text.length <= 600) result[lang] = text
      } catch {
        // The reader marks this line as English only.
      }
    })
  )
  return result
}
