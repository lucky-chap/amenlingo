import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { narrate } from "../lib/narration"

const synth = {
  getVoices: () => [],
  speak: vi.fn<(utterance: SpeechSynthesisUtterance) => void>(),
  cancel: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  speaking: false,
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal("window", { speechSynthesis: synth, setTimeout })
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      text: string
      constructor(text: string) {
        this.text = text
      }
    }
  )
})

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function speak() {
  const advance = vi.fn()
  const issue = vi.fn()
  const player = narrate("Bonjour", "fr", advance, issue)
  player.play()
  const line = synth.speak.mock.calls[0][0]
  return { line, player, advance, issue }
}

const event = {} as SpeechSynthesisEvent

test("audio completion advances exactly once regardless of the line's duration", () => {
  const { line, advance, issue } = speak()
  expect(line.lang).toBe("fr-FR")
  line.onstart?.(event)
  vi.advanceTimersByTime(60000)
  expect(advance).not.toHaveBeenCalled()
  expect(issue).not.toHaveBeenCalled()
  line.onend?.(event)
  line.onend?.(event)
  expect(advance).toHaveBeenCalledOnce()
})

test("canceling a line invalidates late end and error events", () => {
  const { line, player, advance, issue } = speak()
  player.cancel()
  line.onend?.(event)
  line.onerror?.({ error: "canceled" } as SpeechSynthesisErrorEvent)
  expect(advance).not.toHaveBeenCalled()
  expect(issue).not.toHaveBeenCalled()
})

test("pausing and resuming keeps the current utterance", () => {
  const { line, player, advance } = speak()
  player.pause()
  player.play()
  expect(synth.pause).toHaveBeenCalledOnce()
  expect(synth.resume).toHaveBeenCalledOnce()
  expect(synth.speak).toHaveBeenCalledOnce()
  line.onend?.(event)
  expect(advance).toHaveBeenCalledOnce()
})

test("an end event while paused waits for resume", () => {
  const { line, player, advance } = speak()
  player.pause()
  line.onend?.(event)
  expect(advance).not.toHaveBeenCalled()
  player.play()
  expect(advance).toHaveBeenCalledOnce()
})

test("blocked autoplay holds the caption for a manual retry", () => {
  const { line, player, advance, issue } = speak()
  line.onerror?.({ error: "not-allowed" } as SpeechSynthesisErrorEvent)
  expect(issue).toHaveBeenCalledWith("blocked")
  expect(advance).not.toHaveBeenCalled()
  player.play()
  synth.speak.mock.calls[1][0].onend?.(event)
  expect(advance).toHaveBeenCalledOnce()
})

test("silent autoplay refusal prompts for a tap without advancing", () => {
  const { advance, issue } = speak()
  vi.advanceTimersByTime(6000)
  expect(issue).toHaveBeenCalledWith("blocked")
  expect(advance).not.toHaveBeenCalled()
})
