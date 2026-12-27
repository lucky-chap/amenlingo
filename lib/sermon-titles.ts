import type { Language } from "./service"

export type TitleTranslations = Partial<Record<"fr" | "es", string>>

// Also covers previously published samples that only stored the English title.
const prepared = new Map<string, TitleTranslations>([
  [
    "When Fear Finds You Midway",
    {
      fr: "Quand la peur te saisit en chemin",
      es: "Cuando el miedo te alcanza a mitad de camino",
    },
  ],
  [
    "A Seat at the Table",
    { fr: "Une place à table", es: "Un lugar en la mesa" },
  ],
  [
    "Faith Before the First Step",
    { fr: "La foi avant le premier pas", es: "La fe antes del primer paso" },
  ],
  [
    "What Are We Working For?",
    { fr: "Pourquoi travaillons-nous ?", es: "¿Para qué trabajamos?" },
  ],
  [
    "Beyond the Voice Note",
    { fr: "Au-delà du message vocal", es: "Más allá de la nota de voz" },
  ],
  [
    "Faith in the Middle of the Storm",
    { fr: "La foi au cœur de la tempête", es: "Fe en medio de la tormenta" },
  ],
  ["Love your neighbor", { fr: "Aime ton prochain", es: "Ama a tu prójimo" }],
  [
    "Who’s Carrying Your Corner?",
    {
      fr: "Qui tient ton coin de la natte ?",
      es: "¿Quién sostiene tu esquina de la camilla?",
    },
  ],
])

export function preparedTitles(title: string) {
  return prepared.get(title.replaceAll("'", "’"))
}

export function sermonTitle(
  { title, titles }: { title: string; titles?: TitleTranslations },
  lang: Language
) {
  if (lang === "en") return title
  return titles?.[lang] || preparedTitles(title)?.[lang] || title
}
