import { expect, test } from "vitest"
import { readerCaptions, type Caption } from "../lib/service"

test.each(["fr", "es"] as const)(
  "the %s reader never falls back to English",
  (lang) => {
    const captions: Caption[] = [{ sequence: 1, en: "Peace" }]
    expect(readerCaptions(captions, lang)).toEqual([])
    const text = lang === "fr" ? "Paix" : "Paz"
    captions[0][lang] = text
    captions.push({ sequence: 2, en: "Welcome" })
    expect(readerCaptions(captions, lang)).toEqual([{ sequence: 1, text }])
    captions.push({ sequence: 3, en: "Thank you", fr: "Merci", es: "Gracias" })
    expect(readerCaptions(captions, lang).map((c) => c.text)).toEqual([
      text,
      lang === "fr" ? "Merci" : "Gracias",
    ])
    expect(readerCaptions(captions, "en")).toHaveLength(3)
  }
)
