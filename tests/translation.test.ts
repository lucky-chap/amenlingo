import { expect, test, vi } from "vitest"
import {
  packAvailability,
  translationRoute,
  loadTranslators,
  translate,
} from "../lib/translation"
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

test("a missing pack is reported without prompting or starting a download", async () => {
  const create = vi.fn(async () => translator("ok"))
  vi.stubGlobal("window", {
    Translator: {
      availability: async ({ targetLanguage }: { targetLanguage: string }) =>
        targetLanguage === "fr" ? "available" : "downloadable",
      create,
    },
  })
  try {
    expect(await packAvailability()).toEqual(["Spanish"])
    expect(create).not.toHaveBeenCalled()
    const packs = await loadTranslators(new AbortController().signal)
    expect(packs.fr).toBeDefined()
    expect(packs.es).toBeDefined()
    expect(create).toHaveBeenCalledTimes(2)
  } finally {
    vi.unstubAllGlobals()
  }
})
test("unsupported browsers and failed downloads cannot report ready", async () => {
  vi.stubGlobal("window", {})
  const fr = translator("bonjour")
  try {
    expect(await packAvailability()).toBeNull()
    vi.stubGlobal("window", {
      Translator: {
        create: vi
          .fn()
          .mockResolvedValueOnce(fr)
          .mockRejectedValueOnce(Error("offline")),
      },
    })
    await expect(
      loadTranslators(new AbortController().signal)
    ).rejects.toThrow()
    expect(fr.destroy).toHaveBeenCalledOnce()
  } finally {
    vi.unstubAllGlobals()
  }
})

test("longest whole glossary term wins, including literal punctuation and repeated terms", async () => {
  const fr = { translate: vi.fn(async (s: string) => s), destroy: vi.fn() }
  const glossary = "light|lumière|luz\nlight house|phare|faro\nA+B|plus|más"
  expect(
    (
      await translate(
        { en: "Light house, LIGHT, lighting, light A+B" },
        { fr },
        glossary
      )
    ).fr
  ).toBe("phare, lumière, lighting, lumière plus")
})
test("broken term markers fail only the affected language and human text wins", async () => {
  const glossary = "Peace|Paix|Paz"
  for (const reply of ["", "missing", "SBTERM1X SBTERM1X", "SBTERM2X"]) {
    const words = { en: "Peace today", es: "Paz hoy" }
    expect(
      await translate(
        words,
        { fr: translator(reply), es: translator("other") },
        glossary
      )
    ).toEqual(words)
  }
})

test.each([
  ["auto", true, true, true, true],
  ["auto", false, true, false, true],
  ["auto", false, false, false, false],
  ["auto", true, false, true, false],
  ["device", true, true, true, false],
  ["device", false, true, false, false],
  ["cloud", true, true, false, true],
  ["cloud", false, true, false, true],
  ["cloud", true, false, false, false],
] as const)(
  "engine %s with packs=%s and Cloudflare=%s",
  (engine, packs, configured, local, cloud) => {
    expect(translationRoute(engine, packs, configured)).toEqual({
      local,
      cloud,
      ready: local || cloud,
    })
  }
)
