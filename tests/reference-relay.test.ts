import { expect, test, vi } from "vitest"
import { openLiveAudio } from "../lib/live-audio"
import { topic, type Announcement } from "../lib/reference-packet"

const sdk = vi.hoisted(() => ({
  publishData: vi.fn(async () => {}),
  connect: vi.fn(async () => {}),
  data: vi.fn(),
  handlers: new Map<string, (...values: unknown[]) => unknown>(),
}))
vi.mock("livekit-client", () => ({
  LogLevel: { silent: 0 },
  setLogLevel: vi.fn(),
  Track: { Kind: { Audio: "audio" }, Source: { Microphone: "mic" } },
  RoomEvent: {
    DataReceived: "data",
    TrackPublished: "pub",
    TrackSubscribed: "sub",
    TrackUnsubscribed: "unsub",
    ParticipantDisconnected: "gone",
  },
  Room: class {
    remoteParticipants = new Map()
    localParticipant = {
      publishData: sdk.publishData,
      publishTrack: async () => {},
    }
    connect = sdk.connect
    disconnect = async () => {}
    on(event: string, fn: typeof sdk.data) {
      sdk.handlers.set(event, fn)
      if (event === "data") sdk.data = fn
    }
  },
}))
test("the host sends reliable lists to a data-only listener", async () => {
  vi.stubGlobal("window", globalThis)
  const shared = {
    ticket: async () => ({
      url: "wss://example.invalid",
      token: "fixture",
      seconds: 30,
    }),
    failed: vi.fn(),
  }
  const sender: { current: ((a: Announcement) => void) | null } = {
    current: null,
  }
  const receive = vi.fn()
  const closeHost = openLiveAudio({
    ...shared,
    track: { clone: () => ({ stop: vi.fn() }) } as unknown as MediaStreamTrack,
    sender,
    published: async () => true,
  })
  const closeReader = openLiveAudio({
    ...shared,
    audio: false,
    listen: vi.fn(),
    receive,
  })
  try {
    await vi.waitFor(() => expect(sender.current).toBeTypeOf("function"))
    const packet = {
      references: ["John 3:3", "John 3:5"],
      turn: 12,
      revision: 3,
    }
    sender.current!(packet)
    const bytes = new TextEncoder().encode(JSON.stringify(packet))
    expect(sdk.publishData).toHaveBeenCalledWith(bytes, {
      reliable: true,
      topic,
    })
    expect(sdk.connect).toHaveBeenLastCalledWith(
      expect.any(String),
      "fixture",
      { autoSubscribe: false }
    )
    sdk.data(bytes, { identity: "pastor" }, 0, topic)
    expect(receive).toHaveBeenCalledWith(packet)
    expect(shared.failed).not.toHaveBeenCalled()
  } finally {
    closeHost()
    closeReader()
    vi.unstubAllGlobals()
  }
})

test("French listens only to the assigned microphone and ignores unrelated departures and packets", async () => {
  sdk.handlers.clear()
  vi.stubGlobal("window", globalThis)
  vi.stubGlobal("document", { createElement: () => ({}) })
  const listen = vi.fn(),
    receive = vi.fn(),
    failed = vi.fn()
  const chosen = { identity: "fr-active" },
    other = { identity: "pastor" }
  const publication = { kind: "audio", source: "mic", setSubscribed: vi.fn() }
  const track = {
    kind: "audio",
    attach: vi.fn(),
    detach: vi.fn(),
    mediaStreamTrack: new EventTarget(),
  }
  const close = openLiveAudio({
    listen,
    receive,
    failed,
    identity: chosen.identity,
    audio: true,
    ticket: async () => ({
      url: "wss://example.invalid",
      token: "fixture",
      seconds: 30,
    }),
  })
  try {
    await vi.waitFor(() => expect(sdk.handlers.has("pub")).toBe(true))
    const emit = (event: string, ...args: unknown[]) =>
      sdk.handlers.get(event)!(...args)
    emit("pub", publication, other)
    expect(publication.setSubscribed).not.toHaveBeenCalled()
    emit("pub", publication, chosen)
    expect(publication.setSubscribed).toHaveBeenCalledWith(true)
    emit("sub", track, publication, other)
    expect(listen).not.toHaveBeenCalled()
    emit("sub", track, publication, chosen)
    emit("unsub", {}, publication, other)
    emit("gone", other)
    expect(listen).toHaveBeenCalledExactlyOnceWith(track.mediaStreamTrack)
    expect(failed).not.toHaveBeenCalled()
    const packet = new TextEncoder().encode(
      JSON.stringify({ references: ["John 3:3"], turn: 1, revision: 1 })
    )
    emit("data", packet, chosen, 0, topic)
    expect(receive).not.toHaveBeenCalled()
    emit("data", packet, other, 0, topic)
    expect(receive).toHaveBeenCalledOnce()
    emit("gone", chosen)
    expect(failed).toHaveBeenCalledOnce()
    expect(listen).toHaveBeenLastCalledWith(null)
    emit("sub", track, publication, chosen)
    expect(listen).toHaveBeenCalledTimes(2)
  } finally {
    close()
    vi.unstubAllGlobals()
  }
})
