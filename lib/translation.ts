import type { Words } from "./service"

type Translator = {
  translate: (text: string, options: { signal: AbortSignal }) => Promise<string>
  destroy: () => void
}
type Factory = {
  availability?: (options: {
    sourceLanguage: "en"
    targetLanguage: "fr" | "es"
  }) => Promise<string>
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

// Only use installed packs automatically. Leave missing languages to Groq.
export async function installedTranslators(signal: AbortSignal) {
  const factory = (window as Window & { Translator?: Factory }).Translator
  const ready: Partial<Translators> = {}
  await Promise.all(
    (["fr", "es"] as const).map(async (targetLanguage) => {
      const pair = { sourceLanguage: "en", targetLanguage } as const
      try {
        if ((await factory?.availability?.(pair)) !== "available" || !factory)
          return
        const translator = await factory.create({ ...pair, signal })
        if (signal.aborted) translator.destroy()
        else ready[targetLanguage] = translator
      } catch {
        // Unsupported browsers continue with server translation.
      }
    })
  )
  return ready
}

// A single missing language must never block the other two.
export async function translate(
  words: Words,
  translators: Partial<Translators>
): Promise<Words> {
  const result = { ...words }
  await Promise.all(
    (["fr", "es"] as const).map(async (lang) => {
      const local = translators[lang]
      if (!local || words[lang]?.trim()) return
      try {
        const text = await local.translate(words.en, {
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
