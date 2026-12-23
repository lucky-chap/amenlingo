import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { Player, type Clips } from "../lib/player"

function clip(
  sequence: number,
  status: Clips[number]["status"] = "ready"
): Clips[number] {
  return {
    sequence,
    status,
    url: status === "ready" ? String(sequence) : null,
    capturedAt: Date.now(),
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

const fetchClip = vi.fn(async () => new Response("clip"))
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
