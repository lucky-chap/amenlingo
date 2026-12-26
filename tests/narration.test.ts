import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { narrate, demoNarration } from "../lib/narration"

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

function clip() {
  const audio = {
    src: "",
    ended: false,
    error: null as MediaError | null,
    play: vi.fn(async () => {}),
    pause: vi.fn(),
    load: vi.fn(),
    getAttribute: () => audio.src,
    removeAttribute: () => {
      audio.src = ""
    },
    onended: null as (() => void) | null,
    onerror: null as (() => void) | null,
    onplaying: null as (() => void) | null,
  }
  const advance = vi.fn()
  const issue = vi.fn()
  const player = demoNarration(
    audio as unknown as HTMLAudioElement,
    "/test.mp3",
    "Bonjour",
    "fr",
    advance,
    issue
  )
  return { audio, player, advance, issue }
}
test("demo waits for recorded audio and resumes the same clip", () => {
  const { audio, player, advance } = clip()
  player.play()
  audio.onplaying?.()
  vi.advanceTimersByTime(20000)
  expect(synth.speak).not.toHaveBeenCalled()
  player.pause()
  player.play()
  expect(audio.play).toHaveBeenCalledTimes(2)
  expect(audio.src).toBe("/test.mp3")
  audio.ended = true
  audio.onended?.()
  audio.onended?.()
  expect(advance).toHaveBeenCalledOnce()
})
test("missing demo MP3 falls back to speech and ignores canceled callbacks", () => {
  const { audio, player, advance } = clip()
  player.play()
  audio.error = {} as MediaError
  audio.onerror?.()
  expect(synth.speak).toHaveBeenCalledOnce()
  player.cancel()
  synth.speak.mock.calls[0][0].onend?.(event)
  expect(advance).not.toHaveBeenCalled()
})
test("demo autoplay refusal retries the recording on user input", async () => {
  const { audio, player, issue } = clip()
  audio.play.mockRejectedValueOnce(
    new DOMException("blocked", "NotAllowedError")
  )
  player.play()
  await Promise.resolve()
  expect(issue).toHaveBeenCalledWith("blocked")
  player.play()
  expect(audio.play).toHaveBeenCalledTimes(2)
  expect(synth.speak).not.toHaveBeenCalled()
})
test("stalled recording uses speech only if still active", () => {
  const { player } = clip()
  player.play()
  player.pause()
  vi.advanceTimersByTime(11000)
  expect(synth.speak).not.toHaveBeenCalled()
  player.play()
  vi.advanceTimersByTime(11000)
  expect(synth.speak).toHaveBeenCalledOnce()
})
