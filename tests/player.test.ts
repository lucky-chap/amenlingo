import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { Player, recoveryPage, type Clips } from "../lib/player"

function clip(
  sequence: number,
  status: Clips[number]["status"] = "ready"
): Clips[number] {
  return {
    sequence,
    status,
    url: status === "ready" ? String(sequence) : null,
    capturedAt: Date.now(),
    parts: undefined,
    publishedAt: Date.now(),
    translatedAt: undefined,
    playableAt: undefined,
  }
}

const nodes: FakeSource[] = []
class FakeSource {
  buffer?: { duration: number }
  start = vi.fn()
  stop = vi.fn()
  connect = vi.fn()
  onended: (() => void) | null = null
}
class Context {
  currentTime = 0
  state = "running"
  createBufferSource() {
    const node = new FakeSource()
    nodes.push(node)
    return node
  }
  decodeAudioData(bytes: ArrayBuffer) {
    return Promise.resolve({
      duration: Number(new TextDecoder().decode(bytes)) || 1,
    })
  }
  resume() {
    return Promise.resolve()
  }
  suspend() {
    return Promise.resolve()
  }
  close() {
    return Promise.resolve()
  }
}

const fetchClip = vi.fn<
  (url: string, options: RequestInit) => Promise<Response>
>(async () => new Response("clip"))
let player: Player
beforeEach(() => {
  vi.stubGlobal("window", globalThis)
  vi.stubGlobal("AudioContext", Context)
  vi.stubGlobal("fetch", fetchClip)
  player = new Player()
})
afterEach(() => {
  player.close()
  vi.unstubAllGlobals()
  fetchClip.mockClear()
  nodes.length = 0
})
const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

test("English downloads overlap but only the next two clips are scheduled in sequence", async () => {
  let finish!: (response: Response) => void
  fetchClip
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    .mockResolvedValueOnce(new Response("2"))
    .mockResolvedValueOnce(new Response("3"))
  player.update("en", [clip(1)])
  player.play()
  const clips = [clip(1), clip(2), clip(3), clip(4), clip(5)]
  player.update("en", clips)
  player.update("en", clips)
  await settle()
  expect(fetchClip).toHaveBeenCalledTimes(3)
  expect(nodes).toHaveLength(0)
  finish(new Response("1"))
  await settle()
  expect(nodes.map((n) => n.buffer?.duration)).toEqual([1, 2])
  expect(nodes[1].start).toHaveBeenCalledWith(1)
  nodes[0].onended?.()
  await settle()
  expect(nodes.map((n) => n.buffer?.duration)).toEqual([1, 2, 3])
  expect(nodes[2].start).toHaveBeenCalledWith(3)
  expect(fetchClip).toHaveBeenCalledTimes(4)
})

test("a failed English download marks a gap and releases the next buffered clip", async () => {
  fetchClip.mockRejectedValueOnce(new Error())
  player.update("en", [clip(1)])
  player.play()
  player.update("en", [clip(1), clip(2)])
  await settle()
  expect(player.snapshot().gap).toBe(true)
  expect(nodes).toHaveLength(1)
  expect(fetchClip).toHaveBeenCalledTimes(2)
})

test("late join waits for the newest pending turn and plays later arrivals in order only once", async () => {
  player.update("fr", [clip(1), clip(2, "queued")])
  player.play()
  player.update("fr", [clip(1), clip(2, "generating"), clip(3)])
  expect(fetchClip).not.toHaveBeenCalled()
  const clips = [clip(1), clip(2), clip(3), clip(4)]
  player.update("fr", clips)
  await settle()
  expect(fetchClip).toHaveBeenCalledTimes(2)
  expect(fetchClip).toHaveBeenNthCalledWith(1, "2", expect.anything())
  expect(fetchClip).toHaveBeenNthCalledWith(2, "3", expect.anything())
  expect(nodes[1].start).toHaveBeenCalledWith(1)
  nodes[0].onended?.()
  await settle()
  player.update("fr", clips)
  expect(fetchClip).toHaveBeenCalledTimes(3)
  expect(fetchClip).toHaveBeenLastCalledWith("4", expect.anything())
})

test("language switch cancels playing and prefetched clips and ignores a stale download", async () => {
  player.update("en", [clip(1)])
  player.play()
  await settle()
  player.update("en", [clip(1), clip(2)])
  player.update("es", [clip(8), clip(9)])
  await settle()
  expect(nodes[0].stop).toHaveBeenCalledOnce()
  expect(nodes).toHaveLength(2)
  expect(fetchClip).toHaveBeenLastCalledWith("9", expect.anything())
  player.update("en", [clip(1)])
  await settle()
  expect(nodes).toHaveLength(2)
})

test("failed and expired audio are marked, pause bounds the queue and back to live skips ahead", async () => {
  player.update("fr", [clip(1, "failed")])
  player.play()
  expect(player.snapshot().gap).toBe(true)
  player.update("fr", [clip(3)])
  await settle()
  player.pause()
  player.update("fr", [clip(8), clip(9)])
  expect(fetchClip).toHaveBeenCalledTimes(1)
  expect(player.snapshot().mode).toBe("paused")
  player.live()
  await settle()
  expect(nodes[0].stop).toHaveBeenCalledOnce()
  expect(fetchClip).toHaveBeenLastCalledWith("9", expect.anything())
  expect(player.snapshot().gap).toBe(false)
  player.update("fr", [clip(11)])
  await settle()
  expect(player.snapshot().gap).toBe(true)
})

test("French generation waits without a warning and a later complete clip clears a gap", async () => {
  player.update("fr", [clip(1, "generating")])
  player.play()
  expect(player.snapshot()).toMatchObject({ mode: "buffering", gap: false })
  expect(fetchClip).not.toHaveBeenCalled()
  player.update("fr", [clip(1)])
  await settle()
  player.update("fr", [clip(2, "failed"), clip(3)])
  await settle()
  nodes[0].onended?.()
  expect(player.snapshot().gap).toBe(true)
  nodes[1].onended?.()
  expect(player.snapshot().gap).toBe(false)
})

test("translated channels share the active turn and skip completed turns across languages", async () => {
  player.update("fr", [clip(4)])
  player.play()
  await settle()
  expect(player.snapshot().turn).toBe(4)
  player.update("es", [clip(3), clip(4, "generating"), clip(5)], 4)
  expect(nodes[0].stop).toHaveBeenCalledOnce()
  expect(fetchClip).toHaveBeenCalledTimes(1)
  player.update("es", [clip(4), clip(5)], 4)
  await settle()
  expect(player.snapshot().turn).toBe(4)
  nodes[1].onended?.()
  expect(player.snapshot().turn).toBe(5)
  nodes[2].onended?.()
  player.update("fr", [clip(5)], 5)
  expect(fetchClip).toHaveBeenCalledTimes(3)
  player.update("fr", [clip(5), clip(6)], 5)
  await settle()
  expect(player.snapshot().turn).toBe(6)
})

test("blocked autoplay waits for a gesture before fetching the live clip", async () => {
  vi.stubGlobal(
    "AudioContext",
    class extends Context {
      state = "suspended"
      resume() {
        return Promise.resolve()
      }
    }
  )
  player.update("es", [clip(2)])
  player.play()
  await settle()
  expect(player.snapshot().mode).toBe("blocked")
  expect(fetchClip).not.toHaveBeenCalled()
})

test("streamed speech starts before completion, stays on the same turn and never repeats its prefix", async () => {
  const first = { ...clip(4, "generating"), parts: ["start"] }
  player.update("es", [first])
  player.play()
  await settle()
  expect(nodes).toHaveLength(1)
  expect(player.snapshot().turn).toBe(4)
  player.update("es", [first, clip(5)])
  player.update("es", [first, clip(5)])
  expect(fetchClip).toHaveBeenCalledTimes(1)
  player.update("es", [{ ...clip(4), parts: ["start", "middle"] }, clip(5)])
  await settle()
  expect(nodes).toHaveLength(2)
  nodes[0].onended?.()
  await settle()
  expect(player.snapshot().turn).toBe(4)
  nodes[1].onended?.()
  await settle()
  nodes[2].onended?.()
  expect(player.snapshot().turn).toBe(5)
  expect(fetchClip.mock.calls.map(([url]) => url)).toEqual([
    "start",
    "middle",
    "4",
    "5",
  ])
})

test("interrupted streaming reports a gap and unblocks the next turn", async () => {
  const first = { ...clip(2, "generating"), parts: ["start"] }
  player.update("fr", [first])
  player.play()
  await settle()
  player.update("fr", [{ ...first, status: "failed" }, clip(3)])
  await settle()
  expect(player.snapshot().gap).toBe(true)
  nodes[0].onended?.()
  expect(player.snapshot().turn).toBe(3)
})

test("turn timing reports durations without captions or file URLs", async () => {
  const measure = vi.fn()
  vi.stubGlobal("performance", { now: () => 100, measure })
  const now = Date.now()
  player.update("fr", [
    {
      ...clip(1),
      capturedAt: now - 1700,
      publishedAt: now - 900,
      translatedAt: now - 600,
      playableAt: now - 200,
    },
  ])
  player.play()
  await settle()
  expect(measure).toHaveBeenCalledWith(
    "amenlingo-narration",
    expect.objectContaining({
      detail: {
        captureToPublishMs: 800,
        translationMs: 300,
        firstAudioMs: 400,
        deliveryAndWaitMs: expect.any(Number),
        fetchDecodeMs: expect.any(Number),
        queueMs: expect.any(Number),
        totalMs: expect.any(Number),
      },
    })
  )
})

test("a slow Spanish download overlaps its successor without reversing speech", async () => {
  let release!: (r: Response) => void
  fetchClip
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve
        })
    )
    .mockResolvedValueOnce(new Response("2"))
  player.update("es", [clip(1)])
  player.play()
  player.update("es", [clip(1), clip(2), clip(3)])
  await settle()
  expect(fetchClip).toHaveBeenCalledTimes(2)
  expect(nodes).toHaveLength(0)
  release(new Response("1"))
  await settle()
  expect(nodes.map((n) => n.buffer?.duration)).toEqual([1, 2])
})

const intro = {
  ...clip(1, "generating"),
  inlineMp3: new TextEncoder().encode("1.44").buffer,
}
test("a translated MP3 starts inline and the full file plays from the exact handoff once", async () => {
  player.update("fr", [intro])
  player.play()
  player.update("fr", [intro])
  await settle()
  expect(fetchClip).not.toHaveBeenCalled()
  expect(player.snapshot().turn).toBe(1)
  expect(nodes[0].start).toHaveBeenCalledWith(0, 0, 1.416)
  fetchClip.mockResolvedValueOnce(new Response("4"))
  player.update("fr", [clip(1), clip(2)])
  await settle()
  expect(nodes[1].start).toHaveBeenCalledWith(1.416, 1.416)
  nodes[0].onended?.()
  await settle()
  expect(player.snapshot().turn).toBe(1)
  expect(nodes[2].start).toHaveBeenCalledWith(4)
  expect(fetchClip.mock.calls.map(([url]) => url)).toEqual(["1", "2"])
})

test("a rejected preview decode recovers from the beginning of the full MP3", async () => {
  const decode = vi
    .spyOn(Context.prototype, "decodeAudioData")
    .mockRejectedValueOnce(new Error())
  try {
    player.update("es", [intro])
    player.play()
    await settle()
    expect(player.snapshot().gap).toBe(false)
    player.update("es", [clip(1)])
    await settle()
    expect(nodes).toHaveLength(1)
    expect(nodes[0].start).toHaveBeenCalledWith(0)
    expect(player.snapshot()).toMatchObject({ mode: "playing", gap: false })
  } finally {
    decode.mockRestore()
  }
})

test("a language switch discards the MP3 opening and starts the same turn from scratch", async () => {
  player.update("es", [intro])
  player.play()
  await settle()
  player.update("fr", [clip(1)], 1)
  await settle()
  expect(nodes[0].stop).toHaveBeenCalledOnce()
  expect(nodes[1].start).toHaveBeenCalledWith(0)
})

test("complete short inline MP3s need no file download", async () => {
  player.update("es", [
    { ...clip(1), inlineMp3: new TextEncoder().encode("1").buffer },
  ])
  player.play()
  await settle()
  expect(fetchClip).not.toHaveBeenCalled()
  expect(nodes[0].start).toHaveBeenCalledWith(0)
  nodes[0].onended?.()
  expect(player.snapshot().turn).toBeUndefined()
})

test("a repaired translation plays once after the listener skipped the failed slot", async () => {
  player.update("fr", [clip(1, "failed")])
  player.play()
  expect(player.snapshot().gap).toBe(true)
  player.update("fr", [clip(1, "queued")])
  player.update("fr", [clip(1)])
  await settle()
  expect(player.snapshot().gap).toBe(false)
  nodes[0].onended?.()
  player.update("fr", [clip(1)])
  expect(nodes).toHaveLength(1)
})

test("French handoff stops both scheduled voices and resumes only on a fresh turn", async () => {
  const source = { connect: vi.fn(), disconnect: vi.fn() }
  vi.stubGlobal("MediaStream", class {})
  vi.stubGlobal(
    "AudioContext",
    class extends Context {
      createMediaStreamSource() {
        return source
      }
    }
  )
  const microphone = { readyState: "live" } as MediaStreamTrack
  player.update("fr", [clip(1)])
  player.play()
  player.update("fr", [clip(1), clip(2)])
  await settle()
  expect(nodes).toHaveLength(2)
  player.interpret(microphone)
  expect(nodes.every((n) => n.stop.mock.calls.length === 1)).toBe(true)
  expect(player.snapshot().interpreting).toBe(true)
  player.update("fr", [clip(2), clip(3)])
  player.interpret(null)
  expect(source.disconnect).toHaveBeenCalledOnce()
  expect(player.snapshot().mode).toBe("buffering")
  player.update("fr", [clip(2), clip(3), clip(4)])
  await settle()
  expect(fetchClip.mock.calls.map(([url]) => url)).toEqual(["1", "2", "4"])
  player.pause()
  player.interpret(microphone)
  expect(player.snapshot().mode).toBe("paused")
  player.update("es", [clip(5)])
  player.interpret(microphone)
  expect(source.connect).toHaveBeenCalledOnce()
})
test("late AI downloads cannot play over an interpreter", async () => {
  vi.stubGlobal("MediaStream", class {})
  vi.stubGlobal(
    "AudioContext",
    class extends Context {
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() }
      }
    }
  )
  let finish!: (response: Response) => void
  fetchClip.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      })
  )
  player.update("fr", [clip(6)])
  player.play()
  player.interpret({ readyState: "live" } as MediaStreamTrack)
  expect(fetchClip.mock.calls[0][1].signal?.aborted).toBe(true)
  finish(new Response("old"))
  await settle()
  expect(nodes).toHaveLength(0)
  expect(player.snapshot().interpreting).toBe(true)
})

test("a stalled translation opens one extra prefetch slot and preserves order", async () => {
  let release!: (r: Response) => void
  fetchClip.mockResolvedValueOnce(new Response("1")).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve
      })
  )
  player.update("fr", [clip(1)])
  player.play()
  player.update("fr", [clip(1), clip(2), clip(3), clip(4), clip(5)])
  await settle()
  expect(fetchClip).toHaveBeenCalledTimes(2)
  nodes[0].onended?.()
  await settle()
  expect(fetchClip).toHaveBeenCalledTimes(4)
  expect(nodes).toHaveLength(1)
  release(new Response("2"))
  await settle()
  expect(nodes.map((n) => n.buffer?.duration)).toEqual([1, 2, 1])
})

test("an offline listener resumes the pending turn once after repeated snapshots", async () => {
  const events = new EventTarget()
  vi.stubGlobal(
    "window",
    Object.assign(events, {
      setInterval,
      clearInterval,
      setTimeout,
      clearTimeout,
    })
  )
  const network = { onLine: false }
  vi.stubGlobal("navigator", network)
  player.update("fr", [clip(1)])
  player.play()
  player.update("fr", [clip(1)])
  await settle()
  expect(fetchClip).not.toHaveBeenCalled()
  network.onLine = true
  events.dispatchEvent(new Event("online"))
  await settle()
  nodes[0].onended?.()
  player.update("fr", [clip(1)])
  await settle()
  expect(fetchClip).toHaveBeenCalledTimes(1)
  expect(nodes).toHaveLength(1)
})

test("the final translated turn only settles after playback, including its download", async () => {
  player.update("fr", [clip(1, "queued")])
  player.play()
  player.update("fr", [clip(1), clip(2, "generating"), clip(3)])
  await settle()
  nodes[0].onended?.()
  expect(player.snapshot().settledThrough).toBe(1)
  player.update("fr", [clip(1), clip(2), clip(3)])
  expect(player.snapshot().settledThrough).toBeUndefined()
  await settle()
  nodes[1].onended?.()
  expect(player.snapshot().settledThrough).toBeUndefined()
  nodes[2].onended?.()
  expect(player.snapshot().settledThrough).toBe(3)
})

test("a paused listener recovers 60 turns in order without replaying prefetched clips", async () => {
  const all = Array.from({ length: 60 }, (_, i) => clip(i + 1))
  const feed = all.slice(-24)
  player.update("fr", [])
  player.play()
  player.pause()
  const update = () => {
    const after = recoveryPage("fr", feed, player.snapshot().recovery, 0)
    player.update(
      "fr",
      after === undefined ? feed : all.slice(after, after + 24)
    )
  }
  update()
  player.play()
  for (let i = 0; i < 60; i++) {
    await settle()
    expect(player.snapshot().recovery?.after).toBe(i)
    expect(player.snapshot().turn).toBe(i + 1)
    nodes[i].onended?.()
    update()
  }
  expect(fetchClip.mock.calls.map(([url]) => url)).toEqual(
    all.map((c) => c.url)
  )
  expect(player.snapshot().settledThrough).toBe(60)
})

test("Back to live uses the live feed even during recovery", async () => {
  player.update("es", [clip(1)])
  player.play()
  await settle()
  player.live([clip(54), clip(55)])
  await settle()
  expect(player.snapshot().turn).toBe(55)
  expect(nodes[0].stop).toHaveBeenCalledOnce()
})

test("a translated download interrupted mid-request holds its place until reconnect", async () => {
  const events = new EventTarget()
  vi.stubGlobal(
    "window",
    Object.assign(events, {
      setInterval,
      clearInterval,
      setTimeout,
      clearTimeout,
    })
  )
  const network = { onLine: true }
  vi.stubGlobal("navigator", network)
  fetchClip.mockImplementationOnce(async () => {
    network.onLine = false
    throw new TypeError("offline")
  })
  player.update("es", [clip(3)])
  player.play()
  await settle()
  expect(player.snapshot().recovery?.after).toBe(2)
  network.onLine = true
  events.dispatchEvent(new Event("online"))
  await settle()
  expect(player.snapshot().turn).toBe(3)
  expect(fetchClip).toHaveBeenCalledTimes(2)
  expect(nodes).toHaveLength(1)
})

test("Hear everything waits for a pending turn, Follow live can jump to ready speech and reports it", async () => {
  const turns = [1, 2, 3, 4, 5].map((i) => ({
    ...clip(i, i === 2 || i === 5 ? "generating" : "ready"),
    capturedAt: 20000 * i,
  }))
  player.update("fr", turns.slice(0, 1))
  player.play()
  player.update("fr", turns)
  await settle()
  expect(player.snapshot()).toMatchObject({
    listening: "everything",
    turn: 1,
    skipped: 0,
  })
  expect(fetchClip).toHaveBeenCalledTimes(1)
  player.setListening("live")
  await settle()
  expect(nodes[0].stop).not.toHaveBeenCalled()
  expect(player.snapshot()).toMatchObject({ turn: 1, skipped: 2 })
  nodes[0].onended?.()
  expect(player.snapshot().turn).toBe(4)
  player.setListening("everything")
  expect(player.snapshot().skipped).toBe(0)
  expect(fetchClip.mock.calls.map(([url]) => url)).toEqual(["1", "4"])
})

test("Follow live leaves a short backlog and a multipart turn intact", async () => {
  player.setListening("live")
  const partial = {
    ...clip(1, "generating"),
    parts: ["start"],
    capturedAt: 1000,
  }
  player.update("es", [partial])
  player.play()
  const tail = [
    { ...clip(2), capturedAt: 50000 },
    { ...clip(3), capturedAt: 80000 },
  ]
  player.update("es", [partial, ...tail])
  await settle()
  nodes[0].onended?.()
  player.update("es", [{ ...partial, status: "ready", url: "end" }, ...tail])
  await settle()
  expect(fetchClip.mock.calls.map(([url]) => url)).toEqual([
    "start",
    "end",
    "2",
    "3",
  ])
  expect(player.snapshot().skipped).toBe(0)
})

test.each([
  ["everything", 1.1],
  ["live", 1.15],
] as const)(
  "%s schedules compressed speech then returns to normal at the live edge",
  async (mode, speed) => {
    class MonoContext extends Context {
      createBuffer(channels: number, length: number, sampleRate: number) {
        const samples = new Float32Array(length)
        return {
          duration: length / sampleRate,
          numberOfChannels: channels,
          sampleRate,
          getChannelData: () => samples,
        }
      }
      async decodeAudioData() {
        return this.createBuffer(1, 16000, 16000)
      }
    }
    vi.stubGlobal("AudioContext", MonoContext)
    player.setListening(mode)
    const first = { ...clip(1), capturedAt: 10000 }
    player.update("fr", [first])
    player.play()
    player.update("fr", [first, { ...clip(2), capturedAt: 30000 }])
    await settle()
    expect(player.snapshot().speed).toBeCloseTo(speed, 3)
    expect(nodes[0].buffer?.duration).toBeCloseTo(1 / speed, 3)
    expect(nodes[1].start).toHaveBeenCalledWith(nodes[0].buffer?.duration)
    nodes[0].onended?.()
    expect(player.snapshot()).toMatchObject({ turn: 2, speed: 1, skipped: 0 })
  }
)
