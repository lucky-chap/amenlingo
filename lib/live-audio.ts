import type {
  RemoteTrack,
  RemoteTrackPublication,
  RemoteParticipant,
} from "livekit-client"
import { decodeReference, topic, type Announcement } from "./reference-packet"
type Ticket = { url: string; token: string; seconds: number }
type Options = {
  ticket: () => Promise<Ticket>
  failed: () => void
} & (
  | {
      sender: { current: ((a: Announcement) => void) | null }
      track: MediaStreamTrack
      published: (active: boolean) => Promise<boolean>
    }
  | {
      receive: (a: Announcement) => void
      audio: boolean
      identity?: string
      listen: (track: MediaStreamTrack | null) => void
    }
)

// The host and listener each own one connection. Only load the SDK for rooms
// using WebRTC. A cloned track shares the capture device without owning STT.
export function openLiveAudio(options: Options) {
  let closed = false
  let announced = false
  let stopRoom = () => {}
  let detach = () => {}
  let clone: MediaStreamTrack | undefined
  let expiry: number | undefined
  const setup = window.setTimeout(fail, 15000)
  function close() {
    if (closed) return
    closed = true
    clearTimeout(setup)
    clearTimeout(expiry)
    detach()
    clone?.stop()
    stopRoom()
    if ("listen" in options) options.listen(null)
    else options.sender.current = null
    if ("track" in options && announced)
      void options.published(false).catch(() => {})
  }
  function fail() {
    if (closed) return
    close()
    options.failed()
  }
  async function start() {
    const [
      { Room, RoomEvent, Track, LogLevel, setLogLevel },
      { url, token, seconds },
    ] = await Promise.all([import("livekit-client"), options.ticket()])
    if (closed) return
    setLogLevel(LogLevel.silent)
    expiry = window.setTimeout(close, seconds * 1000)
    const room = new Room()
    stopRoom = () => {
      void room.disconnect().catch(() => {})
    }
    room.on(RoomEvent.Disconnected, fail)
    const identity = ("listen" in options && options.identity) || "pastor"
    function select(
      publication: RemoteTrackPublication,
      participant: RemoteParticipant
    ) {
      if (
        !closed &&
        "listen" in options &&
        options.audio &&
        participant.identity === identity &&
        publication.kind === Track.Kind.Audio &&
        publication.source === Track.Source.Microphone
      )
        publication.setSubscribed(true)
    }
    if ("listen" in options) {
      let active: RemoteTrack | undefined
      room.on(RoomEvent.TrackPublished, select)
      room.on(RoomEvent.DataReceived, (data, participant, _kind, channel) => {
        const packet = decodeReference(data, participant?.identity, channel)
        if (!closed && packet) options.receive(packet)
      })
      room.on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
        if (
          closed ||
          !options.audio ||
          participant.identity !== identity ||
          _publication.source !== Track.Source.Microphone ||
          track.kind !== Track.Kind.Audio
        )
          return
        if (
          _publication.isMuted ||
          track.mediaStreamTrack.readyState === "ended"
        )
          return fail()
        clearTimeout(setup)
        // Chromium can suspend remote audio without a media element.
        // Only the Web Audio graph should be audible.
        detach()
        active = track
        const element = document.createElement("audio")
        element.muted = true
        track.attach(element)
        const media = track.mediaStreamTrack
        media.addEventListener("ended", fail)
        detach = () => {
          media.removeEventListener("ended", fail)
          track.detach(element)
        }
        try {
          options.listen(media)
        } catch {
          fail()
        }
      })
      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        if (track === active) fail()
      })
      room.on(RoomEvent.TrackMuted, (publication, p) => {
        if (
          options.audio &&
          p.identity === identity &&
          publication.track === active &&
          active
        )
          fail()
      })
      room.on(RoomEvent.ParticipantDisconnected, (p) => {
        if (options.audio && p.identity === identity) fail()
      })
      room.on(RoomEvent.TrackSubscriptionFailed, (_sid, p) => {
        if (options.audio && p.identity === identity) fail()
      })
    }
    await room.connect(url, token, { autoSubscribe: false })
    if (closed) return stopRoom()
    if ("listen" in options) {
      if (!options.audio) clearTimeout(setup)
      else
        for (const p of room.remoteParticipants.values())
          for (const publication of p.audioTrackPublications.values())
            select(publication, p)
    }
    if ("track" in options) {
      clone = options.track.clone()
      await room.localParticipant.publishTrack(clone, {
        source: Track.Source.Microphone,
      })
      if (closed) return
      options.sender.current = (a) => {
        const bytes = new TextEncoder().encode(JSON.stringify(a))
        void room.localParticipant
          .publishData(bytes, { reliable: true, topic })
          .catch(() => {})
      }
      announced = true
      if (!(await options.published(true))) return fail()
      clearTimeout(setup)
    }
  }
  void start().catch(fail)
  return close
}
