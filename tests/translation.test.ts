import { expect, test, vi } from "vitest"
import { installedTranslators, translate } from "../lib/translation"
import { storm, neighbor } from "../lib/sermons"

const translator = (value: string) => ({
  translate: vi.fn(async () => value),
  destroy: vi.fn(),
})

test("manual translations take priority over automatic ones", async () => {
  const fr = translator("Bonjour")
  const es = translator("Hola")
  const result = await translate({ en: "Hello", fr: "Salut" }, { fr, es })
  expect(result).toEqual({ en: "Hello", fr: "Salut", es: "Hola" })
  expect(fr.translate).not.toHaveBeenCalled()
  expect(es.translate).toHaveBeenCalledOnce()
})

test("a failing language does not lose the English or the other translation", async () => {
  const es = translator("")
  es.translate.mockRejectedValueOnce(new Error("Unavailable"))
  expect(
    await translate({ en: "Hello" }, { fr: translator("Bonjour"), es })
  ).toEqual({ en: "Hello", fr: "Bonjour" })
})

test("oversize and blank output are left out of the caption", async () => {
  expect(
    await translate(
      { en: "Hello" },
      { fr: translator("a".repeat(601)), es: translator("  ") }
    )
  ).toEqual({ en: "Hello" })
})

test.each([storm, neighbor])(
  "$title is complete, ordered and publishable in all languages",
  ({ captions: sample }) => {
    expect(sample.length).toBeGreaterThan(1)
    sample.forEach((line, index) => {
      expect(line.sequence).toBe(index + 1)
      for (const lang of ["en", "fr", "es"] as const) {
        expect(line[lang]?.trim().length).toBeGreaterThan(0)
        expect(line[lang]?.length).toBeLessThanOrEqual(600)
      }
    })
  }
)

test("the storm sermon includes the reading, negations and closing prayer", () => {
  expect(storm.captions).toHaveLength(28)
  const transcript = storm.captions.map((line) => line.en).join(" ")
  expect(transcript).toContain(
    "Gospel of Mark, chapter four, verses thirty-five to forty-one"
  )
  expect(transcript).toContain(
    "God has not forgotten you. He has not abandoned you."
  )
  expect(transcript).toMatch(/Amen. And amen\.$/)
})

test("installed French works without downloading Spanish or blocking server fallback", async () => {
  const create = vi.fn(async () => translator("Bonjour"))
  vi.stubGlobal("window", {
    Translator: {
      availability: async ({ targetLanguage }: { targetLanguage: string }) =>
        targetLanguage === "fr" ? "available" : "downloadable",
      create,
    },
  })
  try {
    const packs = await installedTranslators(new AbortController().signal)
    expect(create).toHaveBeenCalledOnce()
    expect(await translate({ en: "Hello" }, packs)).toEqual({
      en: "Hello",
      fr: "Bonjour",
    })
  } finally {
    vi.unstubAllGlobals()
  }
})
