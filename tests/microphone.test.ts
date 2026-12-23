import { beforeEach, afterEach, expect, test, vi } from "vitest"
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
      streamId: "mic" + sockets.length,
      seconds: 1800,
    })),
    upload: vi.fn(async () => null),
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
  ws.event({ type: "Begin" })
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
  next.event(final)
  next.event({ type: "Termination" })
  expect(mic.final.mock.calls.map(([, id]) => id)).toEqual(["mic0:0", "mic1:0"])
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
