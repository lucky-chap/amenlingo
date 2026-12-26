import { withTerms } from "./glossary"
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

// Checking availability must never initiate a download.
export async function packAvailability(): Promise<string[] | null> {
  const factory = (window as Window & { Translator?: Factory }).Translator
  if (!factory?.create) return null
  const languages = ["fr", "es"] as const
  const names = { fr: "French", es: "Spanish" }
  try {
    const status = await Promise.all(
      languages.map((targetLanguage) =>
        factory.availability?.({ sourceLanguage: "en", targetLanguage })
      )
    )
    if (status.includes("unavailable")) return null
    return languages
      .filter((_, i) => status[i] !== "available")
      .map((lang) => names[lang])
  } catch {
    return null
  }
}

// A single missing language must never block the other two.
export async function translate(
  words: Words,
  translators: Partial<Translators>,
  glossary?: string
): Promise<Words> {
  const result = { ...words }
  await Promise.all(
    (["fr", "es"] as const).map(async (lang) => {
      const local = translators[lang]
      if (!local || words[lang]?.trim()) return
      try {
        const text = await withTerms(words.en, lang, glossary, (s) =>
          local.translate(s, {
            signal: AbortSignal.timeout(7000),
          })
        )
        if (text.trim() && text.length <= 600) result[lang] = text
      } catch {
        // The reader marks this line as English only.
      }
    })
  )
  return result
}

export type TranslationEngine = "auto" | "cloud" | "device"

export function translationEngine(value: string | null): TranslationEngine {
  return value === "cloud" || value === "device" ? value : "auto"
}

export function translationRoute(
  engine: TranslationEngine,
  packsReady: boolean,
  configured: boolean
) {
  const local = engine !== "cloud" && packsReady
  const cloud = engine !== "device" && configured
  return { local, cloud, ready: local || cloud }
}
