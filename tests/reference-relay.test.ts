import { expect, test, vi } from "vitest"
import { openLiveAudio } from "../lib/live-audio"
import { topic, type Announcement } from "../lib/reference-packet"

const sdk = vi.hoisted(() => ({
  publishData: vi.fn(async () => {}),
  connect: vi.fn(async () => {}),
  data: vi.fn(),
}))
vi.mock("livekit-client", () => ({
  LogLevel: { silent: 0 },
  setLogLevel: vi.fn(),
  Track: { Source: { Microphone: "mic" } },
  RoomEvent: { DataReceived: "data" },
  Room: class {
    localParticipant = {
      publishData: sdk.publishData,
      publishTrack: async () => {},
    }
    connect = sdk.connect
    disconnect = async () => {}
    on(event: string, fn: typeof sdk.data) {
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
