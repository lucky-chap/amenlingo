import { beforeEach, afterEach, expect, test, vi } from "vitest"
import { ConvexError } from "convex/values"
import { microphone } from "../lib/live-mic"

const track = { stop: vi.fn() }
const media = vi.fn(async () => ({
  getTracks: () => [track],
  getAudioTracks: () => [track],
}))
const port = {
  start: vi.fn(),
  close: vi.fn(),
  onmessage: null as null | ((event: { data: ArrayBuffer }) => void),
}
const sockets: Socket[] = []
class Socket {
  static OPEN = 1
  readyState = 1
  bufferedAmount = 0
  send = vi.fn()
  onmessage?: (event: { data: string }) => void
  onclose?: () => void
  url: string
  constructor(url: string) {
    this.url = url
    sockets.push(this)
  }
  event(value: object) {
    this.onmessage?.({ data: JSON.stringify(value) })
  }
  close() {
    if (this.readyState === 3) return
    this.readyState = 3
    this.onclose?.()
  }
}
class Context {
  sampleRate = 16000
  audioWorklet = { addModule: async () => {} }
  async resume() {}
  async close() {}
  createMediaStreamSource() {
    return { connect: () => {} }
  }
}

function setup() {
  const callbacks = {
    token: vi.fn(async () => ({
      token: "temporary",
      streamId: "mic0",
      seconds: 1800,
    })),
    upload: vi.fn<(clip: { chunk: number }) => Promise<null>>(async () => null),
    audioNotice: vi.fn(),
    audioState: vi.fn(),
    stats: vi.fn(),
    status: vi.fn(),
    final: vi.fn(),
    draft: vi.fn(),
    error: vi.fn(),
    done: vi.fn(),
  }
  return { ...microphone(callbacks), ...callbacks }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { setTimeout, setInterval })
  )
  vi.stubGlobal("AudioContext", Context)
  vi.stubGlobal(
    "AudioWorkletNode",
    class {
      port = port
      disconnect() {}
    }
  )
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: media } })
  vi.stubGlobal("WebSocket", Socket)
})
afterEach(() => {
  vi.clearAllMocks()
  sockets.length = 0
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test("one stream carries interim, deduplicated finals, buffered PCM, reconnect and clean shutdown", async () => {
  const mic = setup()
  await mic.start()
  const ws = sockets[0]
  expect(new URL(ws.url).searchParams.get("speech_model")).toBe(
    "assemblyai-stt-3-7-realtime"
  )
  expect(new URL(ws.url).searchParams.get("mode")).toBe("min_latency")
  expect(new URL(ws.url).searchParams.get("max_turn_silence")).toBe("640")
  ws.event({ type: "Begin" })
  expect(mic.audioState).toHaveBeenLastCalledWith("clips")
  const turn = {
    type: "Turn",
    turn_order: 0,
    transcript: "Hello",
    end_of_turn: false,
  }
  ws.event(turn)
  expect(mic.draft).toHaveBeenLastCalledWith("Hello")
  expect(mic.final).not.toHaveBeenCalled()
  for (let i = 0; i < 10; i++) port.onmessage?.({ data: new ArrayBuffer(3200) })
  expect(ws.send).toHaveBeenCalledTimes(10)
  expect(mic.upload).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ chunk: 1, pcm: new ArrayBuffer(32000) })
  )
  const final = { ...turn, end_of_turn: true }
  ws.event(final)
  ws.event(final)
  ws.close()
  await vi.advanceTimersByTimeAsync(1000)
  expect(media).toHaveBeenCalledOnce()
  expect(mic.token).toHaveBeenCalledTimes(2)
  const next = sockets[1]
  next.event({ type: "Begin" })
  mic.stop()
  expect(next.send).toHaveBeenLastCalledWith('{"type":"Terminate"}')
  const finished = vi.fn()
  void mic.finished.then(finished)
  await Promise.resolve()
  expect(finished).not.toHaveBeenCalled()
  next.event(final)
  next.event({ type: "Termination" })
  await mic.finished
  expect(finished).toHaveBeenCalledOnce()
  expect(mic.final.mock.calls.map(([, id]) => id)).toEqual([
    "mic0:1:0",
    "mic0:3:0",
  ])
  expect(track.stop).toHaveBeenCalledOnce()
  expect(mic.done).toHaveBeenCalledOnce()
})

test("permission denial never mints a token and leaves a typed fallback", async () => {
  media.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"))
  const mic = setup()
  await mic.start()
  expect(mic.error).toHaveBeenCalledWith(expect.stringMatching(/type/))
  expect(mic.token).not.toHaveBeenCalled()
  expect(mic.done).toHaveBeenCalledOnce()
})

test("a silent microphone stops even when audio frames keep flowing", async () => {
  const mic = setup()
  await mic.start()
  sockets[0].event({ type: "Begin" })
  for (let i = 0; i < 94; i++) {
    port.onmessage?.({ data: new ArrayBuffer(3200) })
    await vi.advanceTimersByTimeAsync(1000)
  }
  expect(track.stop).toHaveBeenCalledOnce()
  expect(mic.error).toHaveBeenCalledWith(
    expect.stringMatching(/without speech/)
  )
  expect(mic.done).toHaveBeenCalledOnce()
})

function feedSeconds(seconds: number) {
  for (let i = 0; i < seconds * 10; i++) {
    port.onmessage?.({ data: new ArrayBuffer(3200) })
  }
}

test("a brief Convex stall preserves audio in order while transcription continues", async () => {
  const mic = setup()
  let resume!: () => void
  const waiting = new Promise<null>((resolve) => {
    resume = () => resolve(null)
  })
  mic.upload.mockReturnValue(waiting)
  await mic.start()
  const ws = sockets[0]
  ws.event({ type: "Begin" })
  feedSeconds(5)
  expect(mic.upload).toHaveBeenCalledTimes(3)
  expect(ws.send).toHaveBeenCalledTimes(50)
  resume()
  await vi.advanceTimersByTimeAsync(1500)
  expect(mic.upload.mock.calls.map(([clip]) => clip.chunk)).toEqual([
    1, 2, 3, 4, 5,
  ])
  expect(mic.error).not.toHaveBeenCalled()
  expect(mic.audioNotice).not.toHaveBeenCalledWith(
    expect.stringMatching(/gap|failed|skipped/)
  )
  mic.stop(true)
})

test("a long stall drops only the oldest unsent PCM, warns and recovers", async () => {
  const mic = setup()
  let resume!: () => void
  const waiting = new Promise<null>((resolve) => {
    resume = () => resolve(null)
  })
  mic.upload.mockReturnValue(waiting)
  await mic.start()
  sockets[0].event({ type: "Begin" })
  feedSeconds(10)
  expect(mic.audioNotice).toHaveBeenLastCalledWith(
    expect.stringMatching(/skipped/)
  )
  expect(mic.upload).toHaveBeenCalledTimes(3)
  resume()
  await vi.advanceTimersByTimeAsync(4000)
  expect(mic.upload.mock.calls.map(([clip]) => clip.chunk)).toEqual([
    1, 2, 3, 7, 8, 9, 10,
  ])
  expect(mic.audioNotice).toHaveBeenLastCalledWith("")
  mic.stop(true)
})

test("stop lets queued audio drain after the speech socket closes", async () => {
  const mic = setup()
  let resume!: () => void
  mic.upload.mockReturnValue(
    new Promise<null>((resolve) => {
      resume = () => resolve(null)
    })
  )
  await mic.start()
  sockets[0].event({ type: "Begin" })
  feedSeconds(4.5)
  mic.stop()
  sockets[0].event({ type: "Termination" })
  expect(track.stop).toHaveBeenCalledOnce()
  expect(mic.done).not.toHaveBeenCalled()
  resume()
  await vi.advanceTimersByTimeAsync(1500)
  expect(mic.upload.mock.calls.map(([clip]) => clip.chunk)).toEqual([
    1, 2, 3, 4, 5,
  ])
  expect(mic.done).toHaveBeenCalledOnce()
})

test("stale audio sessions stop uploading without interrupting live transcription", async () => {
  const mic = setup()
  mic.upload.mockRejectedValueOnce(new ConvexError("Inactive microphone."))
  await mic.start()
  sockets[0].event({ type: "Begin" })
  feedSeconds(1)
  await vi.advanceTimersByTimeAsync(1000)
  feedSeconds(1)
  expect(mic.upload).toHaveBeenCalledOnce()
  expect(sockets[0].send).toHaveBeenCalledTimes(20)
  expect(mic.audioNotice).toHaveBeenLastCalledWith(
    expect.stringMatching(/Restart the mic/)
  )
  mic.stop(true)
})

test("temporary upload failures are sanitized and the next success clears the alert", async () => {
  const mic = setup()
  mic.upload.mockRejectedValueOnce(new Error("secret"))
  await mic.start()
  sockets[0].event({ type: "Begin" })
  feedSeconds(1)
  await vi.advanceTimersByTimeAsync(1000)
  expect(mic.audioNotice).toHaveBeenLastCalledWith(
    expect.stringMatching(/failed to upload/)
  )
  expect(JSON.stringify(mic.audioNotice.mock.calls)).not.toContain("secret")
  feedSeconds(1)
  await vi.advanceTimersByTimeAsync(1000)
  expect(mic.audioNotice).toHaveBeenLastCalledWith("")
  mic.stop(true)
})

test("audible input with delayed transcription gets a bounded grace period", async () => {
  const mic = setup()
  await mic.start()
  sockets[0].event({ type: "Begin" })
  for (let i = 0; i < 95; i++) {
    port.onmessage?.({ data: new Int16Array(1600).fill(1500).buffer })
    await vi.advanceTimersByTimeAsync(1000)
  }
  expect(track.stop).not.toHaveBeenCalled()
  expect(mic.error).toHaveBeenCalledWith(
    expect.stringMatching(/audio detected/)
  )
  sockets[0].event({ type: "Turn", turn_order: 1, transcript: "Hello" })
  expect(mic.error).toHaveBeenLastCalledWith("")
  mic.stop(true)
})

test("slow uploads can finish after speech shutdown without losing queued clips", async () => {
  const mic = setup()
  mic.upload.mockImplementationOnce(
    () => new Promise((resolve) => setTimeout(() => resolve(null), 4000))
  )
  mic.upload.mockImplementationOnce(
    () => new Promise((resolve) => setTimeout(() => resolve(null), 4000))
  )
  mic.upload.mockImplementationOnce(
    () => new Promise((resolve) => setTimeout(() => resolve(null), 4000))
  )
  await mic.start()
  sockets[0].event({ type: "Begin" })
  feedSeconds(5)
  mic.stop()
  await vi.advanceTimersByTimeAsync(5500)
  expect(mic.upload).toHaveBeenCalledTimes(5)
  expect(mic.done).toHaveBeenCalledOnce()
  expect(mic.audioNotice).not.toHaveBeenCalledWith(
    expect.stringMatching(/buffered/)
  )
})

test("LiveKit reuses the microphone, bypasses uploads and falls back without stopping transcription", async () => {
  const callbacks = setup()
  let fallback!: () => void
  let ready!: () => void
  const close = vi.fn()
  const mic = microphone({
    ...callbacks,
    token: async () => ({
      token: "temporary",
      seconds: 1800,
      streamId: "mic",
      livekit: true,
    }),
    relay: (input, id, failed, published) => {
      expect(input).toBe(track)
      expect(id).toBe("mic")
      fallback = failed
      ready = published
      return close
    },
  })
  await mic.start()
  sockets[0].event({ type: "Begin" })
  expect(callbacks.audioState).toHaveBeenLastCalledWith("connecting")
  ready()
  expect(callbacks.audioState).toHaveBeenLastCalledWith("livekit")
  feedSeconds(3)
  expect(callbacks.upload).not.toHaveBeenCalled()
  expect(sockets[0].send).toHaveBeenCalledTimes(30)
  fallback()
  ready()
  expect(callbacks.audioState).toHaveBeenLastCalledWith("clips")
  feedSeconds(1)
  expect(callbacks.upload).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(5000)
  ready()
  expect(callbacks.audioState).toHaveBeenLastCalledWith("livekit")
  feedSeconds(1)
  expect(callbacks.upload).toHaveBeenCalledOnce()
  mic.stop(true)
  expect(callbacks.audioState).toHaveBeenLastCalledWith(undefined)
  expect(close).toHaveBeenCalledOnce()
})

test.each([true, false])(
  "requests one final for long speech (pause: %s), never publishes a draft",
  async (pause) => {
    const mic = setup()
    await mic.start()
    const ws = sockets[0]
    ws.event({ type: "Begin" })
    const turn = {
      type: "Turn",
      turn_order: 1,
      words: [{ start: 500 }],
      transcript: "Draft",
      end_of_turn: false,
    }
    vi.advanceTimersByTime(1500)
    ws.event(turn)
    const frame = (quiet: boolean) =>
      port.onmessage?.({
        data: new Int16Array(1600).fill(quiet ? 0 : 1500).buffer,
      })
    vi.advanceTimersByTime(1400)
    frame(true)
    vi.advanceTimersByTime(100)
    frame(false)
    const requests = () =>
      ws.send.mock.calls.filter(([arg]) => arg === '{"type":"ForceEndpoint"}')
    expect(requests()).toHaveLength(0)
    if (!pause) vi.advanceTimersByTime(1500)
    frame(pause)
    expect(requests()).toHaveLength(1)
    ws.event(turn)
    frame(true)
    expect(requests()).toHaveLength(1)
    expect(mic.final).not.toHaveBeenCalled()
    const final = { ...turn, transcript: "Final", end_of_turn: true }
    ws.event(final)
    ws.event(final)
    expect(mic.final).toHaveBeenCalledExactlyOnceWith(
      "Final",
      "mic0:1:1",
      expect.any(Number)
    )
    ws.event({ ...turn, turn_order: 2 })
    ws.event({ ...turn, turn_order: 2, transcript: "", end_of_turn: true })
    vi.advanceTimersByTime(6000)
    frame(true)
    expect(requests()).toHaveLength(1)
    mic.stop(true)
  }
)

test("quiet pauses and isolated noise do not trigger warnings or translate non-speech", async () => {
  const mic = setup()
  await mic.start()
  const ws = sockets[0]
  ws.event({ type: "Begin" })
  for (let i = 0; i < 35; i++) {
    port.onmessage?.({
      data: new Int16Array(1600).fill(i === 29 ? 1800 : 0).buffer,
    })
    vi.advanceTimersByTime(1000)
  }
  expect(mic.error).not.toHaveBeenCalled()
  for (const [turn_order, transcript] of [
    "...",
    "[Music]",
    "(inaudible)",
    "Go",
  ].entries())
    ws.event({ type: "Turn", turn_order, transcript, end_of_turn: true })
  expect(mic.final).toHaveBeenCalledExactlyOnceWith(
    "Go",
    "mic0:1:3",
    expect.any(Number)
  )
  mic.stop(true)
})

test("offline recovery reuses capture, rejects stale finals and ignores duplicate updates", async () => {
  const mic = setup()
  await mic.start()
  expect(mic.status).toHaveBeenLastCalledWith("Connecting")
  const old = sockets[0]
  old.event({ type: "Begin" })
  expect(mic.status).toHaveBeenLastCalledWith("Live")
  const turn = {
    type: "Turn",
    turn_order: 0,
    transcript: "Genesis chapter two verse three",
    end_of_turn: true,
  }
  mic.setConnected(false)
  expect(mic.status).toHaveBeenLastCalledWith("Offline")
  old.event(turn)
  await vi.advanceTimersByTimeAsync(35000)
  expect(mic.token).toHaveBeenCalledOnce()
  expect(mic.final).not.toHaveBeenCalled()
  mic.setConnected(true)
  mic.setConnected(true)
  expect(mic.status).toHaveBeenLastCalledWith("Reconnecting")
  await vi.advanceTimersByTimeAsync(1000)
  const fresh = sockets[1]
  fresh.event({ type: "Begin" })
  expect(mic.status).toHaveBeenLastCalledWith("Live")
  fresh.event(turn)
  fresh.event(turn)
  old.event(turn)
  expect(mic.final).toHaveBeenCalledOnce()
  expect(mic.token).toHaveBeenCalledTimes(2)
  mic.stop(true)
  expect(mic.status).toHaveBeenLastCalledWith("Idle")
})
test("pausing while offline prevents automatic restart", async () => {
  const mic = setup()
  await mic.start()
  sockets[0].event({ type: "Begin" })
  mic.setConnected(false)
  mic.stop(true)
  mic.setConnected(true)
  await vi.advanceTimersByTimeAsync(5000)
  expect(mic.token).toHaveBeenCalledOnce()
  expect(mic.done).toHaveBeenCalledOnce()
})
test("a prolonged outage releases the microphone", async () => {
  const mic = setup()
  await mic.start()
  sockets[0].event({ type: "Begin" })
  mic.setConnected(false)
  await vi.advanceTimersByTimeAsync(61000)
  expect(mic.error).toHaveBeenCalledWith(expect.stringMatching(/offline/))
  expect(mic.done).toHaveBeenCalledOnce()
})

test("speech renewal leaves the published LiveKit track untouched", async () => {
  const callbacks = setup()
  const close = vi.fn()
  const relay = vi.fn(
    (
      _track: MediaStreamTrack,
      _id: string,
      _fail: () => void,
      ready: () => void
    ) => {
      ready()
      return close
    }
  )
  const mic = microphone({
    ...callbacks,
    relay,
    token: async () => ({
      streamId: "mic",
      token: "temporary",
      seconds: 1800,
      livekit: true,
    }),
  })
  await mic.start()
  sockets[0].event({ type: "Begin" })
  sockets[0].close()
  feedSeconds(1)
  expect(close).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1000)
  sockets[1].event({ type: "Begin" })
  feedSeconds(1)
  expect(relay).toHaveBeenCalledOnce()
  expect(callbacks.upload).not.toHaveBeenCalled()
  expect(sockets[1].send).toHaveBeenCalledTimes(20)
  expect(callbacks.stats).toHaveBeenLastCalledWith(
    expect.objectContaining({
      interruptions: 1,
      recoveryMs: 1000,
      bufferedMs: 0,
    })
  )
  mic.stop(true)
  expect(close).toHaveBeenCalledOnce()
})

test.each([5, 10, 20])(
  "offline for %i seconds preserves only unsent frames in order within ten seconds",
  async (seconds) => {
    const mic = setup()
    await mic.start()
    sockets[0].event({ type: "Begin" })
    feedSeconds(1)
    mic.setConnected(false)
    const frame = (n: number) => {
      const data = new ArrayBuffer(3200)
      new Int32Array(data)[0] = n
      port.onmessage?.({ data })
    }
    for (let i = 0; i < seconds * 10; i++) {
      frame(i)
      await vi.advanceTimersByTimeAsync(100)
    }
    mic.setConnected(true)
    await vi.advanceTimersByTimeAsync(1000)
    sockets[1].event({ type: "Begin" })
    const retained = Math.min(100, seconds * 10)
    for (let i = 0; i < retained; i++) frame(seconds * 10 + i)
    expect(
      sockets[1].send.mock.calls.map(([data]) => new Int32Array(data)[0])
    ).toEqual(
      Array.from(
        { length: retained * 2 },
        (_, i) => seconds * 10 - retained + i
      )
    )
    expect(mic.stats).toHaveBeenLastCalledWith(
      expect.objectContaining({
        bufferedMs: 0,
        droppedMs: Math.max(0, seconds - 10) * 1000,
      })
    )
    expect(mic.upload.mock.calls[1][0].chunk).toBe(2)
    expect(mic.token).toHaveBeenLastCalledWith("mic0")
    mic.stop(true)
  }
)

test("speech outage beyond a minute keeps healthy English clips running and caps retry delay", async () => {
  const mic = setup()
  await mic.start()
  sockets[0].event({ type: "Begin" })
  mic.token.mockRejectedValue(new Error())
  sockets[0].close()
  for (let i = 0; i < 61; i++) {
    feedSeconds(1)
    await vi.advanceTimersByTimeAsync(1000)
  }
  expect(mic.upload).toHaveBeenCalledTimes(61)
  expect(mic.token).toHaveBeenCalledTimes(8)
  expect(track.stop).not.toHaveBeenCalled()
  mic.stop(true)
  await vi.advanceTimersByTimeAsync(30000)
  expect(mic.token).toHaveBeenCalledTimes(8)
})

test("brief socket congestion queues speech and drains it in order without reconnecting", async () => {
  const mic = setup()
  await mic.start()
  const ws = sockets[0]
  ws.event({ type: "Begin" })
  ws.bufferedAmount = 65000
  const frames = Array.from({ length: 20 }, () => new ArrayBuffer(3200))
  frames.forEach((data, index) => {
    if (index === 10) {
      expect(ws.send).not.toHaveBeenCalled()
      ws.bufferedAmount = 0
    }
    port.onmessage?.({ data })
    vi.advanceTimersByTime(100)
  })
  expect(ws.send).toHaveBeenCalledTimes(20)
  frames.forEach((frame, index) =>
    expect(ws.send.mock.calls[index][0]).toBe(frame)
  )
  expect(mic.stats).toHaveBeenLastCalledWith(
    expect.objectContaining({ bufferedMs: 0, interruptions: 0 })
  )
  mic.stop(true)
})

test("persistent speech congestion triggers recovery after two seconds", async () => {
  const mic = setup()
  await mic.start()
  const ws = sockets[0]
  ws.event({ type: "Begin" })
  ws.bufferedAmount = 65000
  feedSeconds(1)
  vi.advanceTimersByTime(2000)
  port.onmessage?.({ data: new ArrayBuffer(3200) })
  expect(mic.status).toHaveBeenLastCalledWith("Reconnecting")
  expect(mic.stats).toHaveBeenLastCalledWith(
    expect.objectContaining({ bufferedMs: 1100, interruptions: 1 })
  )
  mic.stop(true)
})
