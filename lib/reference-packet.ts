import { parsePin, label } from "./scripture"
export const topic = "scripture.v1"
export type Announcement = {
  revision: number
  references: string[]
  turn: number
}

export function decodeReference(
  bytes: Uint8Array,
  sender?: string,
  channel?: string
): Announcement | undefined {
  if (sender !== "pastor" || channel !== topic || bytes.length > 12000) return
  try {
    const { revision, references, turn } = JSON.parse(
      new TextDecoder().decode(bytes)
    )
    if (
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      !Number.isSafeInteger(turn) ||
      turn < 0 ||
      !Array.isArray(references) ||
      !references.length ||
      references.length > 256
    )
      return
    for (const name of references) {
      const p = typeof name === "string" ? parsePin(name) : undefined
      if (!p || label(p, "en") !== name) return
    }
    return { revision, references, turn }
  } catch {
    return
  }
}
