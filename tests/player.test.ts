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
  decodeAudioData() {
    return Promise.resolve({ duration: 1 })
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
