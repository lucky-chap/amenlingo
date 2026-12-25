// @vitest-environment node
import { readFileSync } from "node:fs"
import { expect, test } from "vitest"
import { scan, label, settleMs, type Cursor } from "../lib/scripture"

type Turn = {
  transcript: string
  turn_order: number
  end_of_turn: boolean
  pauseMs?: number
  expected?: string[]
}
test("saved Scripture transcript replay", () => {
  const file = process.env.TRANSCRIPT ?? "tests/transcript.json"
  const events: Turn[] = JSON.parse(readFileSync(file, "utf8"))
  let cursor: Cursor = {},
    highest = -1,
    hits = 0
  const misses: string[] = [],
    falsePositives: string[] = []
  for (const [index, event] of events.entries()) {
    const {
      turn_order,
      transcript,
      end_of_turn,
      expected = [],
      pauseMs = 0,
    } = event
    if (
      !Number.isSafeInteger(turn_order) ||
      typeof transcript !== "string" ||
      typeof end_of_turn !== "boolean"
    )
      throw Error("Invalid turn at index " + index)
    const actual: string[] = []
    if (end_of_turn && turn_order > highest) {
      highest = turn_order
      const result = scan(transcript, cursor, true)
      cursor = result.cursor
      actual.push(...result.found.map((p) => label(p, "en")))
      if (cursor.tail && (pauseMs >= settleMs || index === events.length - 1)) {
        const settled = scan("", cursor)
        if (settled.found.length) {
          cursor = settled.cursor
          actual.push(...settled.found.map((p) => label(p, "en")))
        }
      }
    }
    for (const name of expected) {
      const i = actual.indexOf(name)
      if (i < 0) misses.push(turn_order + " " + name)
      else {
        actual.splice(i, 1)
        hits++
      }
    }
    falsePositives.push(...actual.map((name) => turn_order + " " + name))
  }
  console.log({
    hits,
    misses: misses.length,
    falsePositives: falsePositives.length,
  })
  expect({ misses, falsePositives }).toEqual({ misses: [], falsePositives: [] })
})
