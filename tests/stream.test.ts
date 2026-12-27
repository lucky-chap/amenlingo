import { test, expect } from "vitest"
import { introBytes, streamMp3, streamPcm } from "../lib/speech-stream"
import { catchUpRate, compressSpeech, trimPauses } from "../lib/catch-up"

test("a different MP3 frame layout keeps the full file without offering a partial decode", async () => {
  const input = new Uint8Array(introBytes + 400)
  input.set([0xff, 0xf3, 0x64, 0xc4])
  const audio = await streamMp3(new Blob([input]).stream(), async () => {
    throw new Error("Unaligned MP3 preview")
  })
  expect(new Uint8Array(audio)).toEqual(input)
})

test("a closed turn stops reading the MP3 stream and cannot publish a file", async () => {
  let cancelled = false
  const bytes = new Uint8Array(introBytes + 1)
  for (let i = 0; i < introBytes; i += 144)
    bytes.set([0xff, 0xf3, 0x64, 0xc4], i)
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
    },
    cancel() {
      cancelled = true
    },
  })
  await expect(streamMp3(body, async () => false)).rejects.toThrow()
  expect(cancelled).toBe(true)
})

test("arbitrary network boundaries preserve every PCM sample", async () => {
  const input = Uint8Array.from({ length: 300000 }, (_, i) => i % 251)
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(input.slice(0, 1))
      c.enqueue(input.slice(1, 31913))
      c.enqueue(input.slice(31913))
      c.close()
    },
  })
  const parts: ArrayBuffer[] = []
  parts.push(
    await streamPcm(body, async (bytes, index) => {
      expect(index).toBe(parts.length)
      parts.push(bytes)
      return true
    })
  )
  expect(parts.map((b) => b.byteLength)).toEqual([32000, 96000, 96000, 76000])
  const result = new Uint8Array(await new Blob(parts).arrayBuffer())
  expect(result.length).toBe(input.length)
  expect(result.every((v, i) => v === input[i])).toBe(true)
})
test("silent gaps shrink by at most 8% of clip length, preserving voiced samples", () => {
  const samples = new Float32Array(16000).fill(0.4)
  samples.fill(0, 4000, 9000)
  const result = trimPauses(samples, 16000)
  expect(result.length).toBe(14720)
  expect(result.filter((v) => v !== 0).length).toBe(11000)
  expect(trimPauses(samples.fill(0.2), 16000).length).toBe(16000)
})

test("an expired turn cancels the provider stream before reading more audio", async () => {
  let cancelled = false
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new Uint8Array(35200))
    },
    cancel() {
      cancelled = true
    },
  })
  await expect(streamPcm(body, async () => false)).rejects.toThrow()
  expect(cancelled).toBe(true)
})

test("catch-up is tiered, bounded and returns to normal near live", () => {
  expect(
    [6000, 7000, 15000, 50000].map((ms) => catchUpRate("everything", ms))
  ).toEqual([1, 1.05, 1.1, 1.1])
  expect(
    [50000, 15000, 7000, 6000, 0].map((ms) => catchUpRate("live", ms))
  ).toEqual([1.15, 1.15, 1.1, 1, 1])
})

test.each([16000, 44100, 48000])(
  "speech compression preserves a test tone's pitch and part boundaries at %i Hz",
  (rate) => {
    const input = Float32Array.from({ length: rate * 2 }, (_, i) =>
      Math.sin((2 * Math.PI * 200 * i) / rate)
    )
    for (const speed of [1.05, 1.1, 1.15]) {
      const result = compressSpeech(input, rate, speed)
      expect(result.length).toBe(Math.ceil(input.length / speed))
      const cycles = result.reduce(
        (n, x, i) => n + Number(x > 0 && result[i - 1] <= 0),
        0
      )
      expect(Math.abs((cycles * rate) / result.length - 200)).toBeLessThan(2)
      expect(result.slice(0, 30)).toEqual(input.slice(0, 30))
      expect(result.slice(-30)).toEqual(input.slice(-30))
    }
  }
)
