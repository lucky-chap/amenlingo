import { originalUploads, type OriginalClip } from "./original-uploads"
import { bytesPerSecond } from "./pcm"
import { report } from "./report"

export type FinalTurn = (text: string, id: string, capturedAt: number) => void
export type MicAudio = "connecting" | "livekit" | "clips"
export type TranscriptionStatus =
  "Idle" | "Connecting" | "Live" | "Reconnecting" | "Offline" | "Finishing"
type Callbacks = {
  status?: (status: TranscriptionStatus) => void
  token: () => Promise<{
    token: string
    streamId: string
    seconds: number
    livekit?: boolean
  }>
  relay?: (
    track: MediaStreamTrack,
    streamId: string,
    fallback: () => void,
    ready: () => void
  ) => () => void
  audioState?: (state: MicAudio | undefined) => void
  upload: (clip: OriginalClip) => Promise<unknown>
  audioNotice: (message: string) => void
  final: FinalTurn
  draft: (text: string) => void
  error: (text: string) => void
  done: () => void
}

export function microphone(callbacks: Callbacks) {
  let stream: MediaStream | undefined
  let context: AudioContext | undefined
  let processor: AudioWorkletNode | undefined
  let socket: WebSocket | undefined
  let stopping = false
  let closed = false
  let retries = 0
  let online = true
  let generation = 0
  let interruptedAt: number | undefined
  let relayRetry: number | undefined
  let stableSince = 0
  let uploads: ReturnType<typeof originalUploads> | undefined
  let closeRelay: (() => void) | undefined
  let flush = () => {}
  let timer: number | undefined
  let watchdog: number | undefined
  let deadline = Infinity
  let lastFrame = Date.now()
  let lastSpeech = Date.now()
  let lastSignal = -Infinity
  let audibleFrames = 0
  let warned = false
  let drainTimer: number | undefined

  function finish() {
    if (closed) return
    closed = true
    clearTimeout(drainTimer)
    clearTimeout(timer)
    uploads?.cancel()
    socket?.close()
    socket = undefined
    callbacks.status?.("Idle")
    callbacks.done()
  }

  function stop(immediate = false) {
    if (stopping) {
      if (immediate) finish()
      return
    }
    stopping = true
    callbacks.status?.("Finishing")
    clearTimeout(relayRetry)
    callbacks.audioState?.(undefined)
    closeRelay?.()
    clearTimeout(timer)
    clearInterval(watchdog)
    window.removeEventListener("pagehide", leave)
    processor?.port.close()
    processor?.disconnect()
    stream?.getTracks().forEach((t) => t.stop())
    void context?.close().catch(() => {})
    if (!immediate) {
      flush()
      callbacks.draft("Finishing…")
      drainTimer = window.setTimeout(finish, 8000)
    }
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "Terminate" }))
      if (!immediate) {
        // Bound speech shutdown separately from the remaining English uploads.
        timer = window.setTimeout(() => {
          const ws = socket
          socket = undefined
          ws?.close()
          waitForUploads()
        }, 2500)
        return
      }
    }
    if (immediate) finish()
    else waitForUploads()
  }

  function waitForUploads() {
    clearTimeout(timer)
    if (uploads) uploads.whenIdle(finish)
    else finish()
  }
  function leave() {
    stop(true)
  }
  function fail(message: string) {
    if (stopping) return
    callbacks.error(message)
    report("Microphone")
    stop()
  }
  function recover() {
    if (stopping) return waitForUploads()
    clearTimeout(timer)
    clearTimeout(relayRetry)
    generation++
    const previous = socket
    socket = undefined
    previous?.close()
    closeRelay?.()
    closeRelay = undefined
    callbacks.audioState?.(undefined)
    if (processor) processor.port.onmessage = null
    flush()
    flush = () => {}
    interruptedAt ??= Date.now()
    if (stableSince && Date.now() - stableSince >= 60000) retries = 0
    stableSince = 0
    if (!online) {
      callbacks.status?.("Offline")
      callbacks.draft("Offline. Waiting for the connection…")
      return
    }
    callbacks.status?.("Reconnecting")
    if (++retries > 3)
      return fail("Speech disconnected. Start the service again or type below.")
    callbacks.error(
      "Reconnecting transcription. Speech during the interruption may be missing."
    )
    callbacks.draft("Reconnecting…")
    timer = window.setTimeout(connect, 1000 * 2 ** (retries - 1))
  }

  function setConnected(connected: boolean) {
    if (stopping || connected === online) return
    online = connected
    if (!processor) return
    recover()
  }
  async function connect() {
    if (stopping || !online) return
    const attempt = ++generation
    try {
      uploads?.cancel()
      const start = Date.now()
      const { token, streamId, seconds, livekit } = await callbacks.token()
      if (stopping || attempt !== generation) return
      deadline = Math.min(deadline, start + seconds * 1000)
      const params = new URLSearchParams({
        token,
        speech_model: "assemblyai-stt-3-7-realtime",
        mode: "min_latency",
        max_turn_silence: "640",
        sample_rate: "16000",
        encoding: "pcm_s16le",
      })
      const ws = new WebSocket("wss://streaming.assemblyai.com/v3/ws?" + params)
      socket = ws
      timer = window.setTimeout(() => ws.close(), 10000)
      ws.onclose = () => {
        if (socket === ws) recover()
      }
      ws.onerror = () => ws.close()

      let chunk = 0
      let buffer = new Uint8Array(bytesPerSecond)
      let offset = 0
      let capturedAt = 0
      let began = 0
      let highestFinal = -1
      let partialOrder = -1
      let partialStart = 0
      let requestedEnd = -1
      const channel = originalUploads(callbacks.upload, callbacks.audioNotice)
      uploads = channel
      callbacks.audioNotice("")
      flush = () => {
        if (!offset) return
        channel.enqueue({
          streamId,
          chunk: ++chunk,
          capturedAt,
          pcm: buffer.buffer.slice(0, offset),
        })
        buffer = new Uint8Array(bytesPerSecond)
        offset = 0
      }
      ws.onmessage = ({ data }) => {
        if (socket !== ws) return
        let message
        try {
          message = JSON.parse(data)
        } catch {
          ws.close()
          return
        }
        if (message?.type === "Begin" && !stopping && !began) {
          clearTimeout(timer)
          if (retries)
            callbacks.error("Mic reconnected. Check the last caption for gaps.")
          interruptedAt = undefined
          callbacks.status?.("Live")
          began = stableSince = lastSpeech = lastFrame = Date.now()
          callbacks.draft("")
          let relaying = false
          callbacks.audioState?.(
            livekit && callbacks.relay ? "connecting" : "clips"
          )
          if (livekit && callbacks.relay) {
            relaying = true
            const relay = callbacks.relay
            let attempts = 0
            function publishTrack() {
              if (stopping || socket !== ws) return
              let failed = false
              closeRelay = relay(
                stream!.getAudioTracks()[0],
                streamId,
                () => {
                  if (failed || stopping || socket !== ws) return
                  failed = true
                  relaying = false
                  callbacks.audioState?.("clips")
                  callbacks.audioNotice(
                    "LiveKit disconnected. English continues in short clips."
                  )
                  if (++attempts <= 3)
                    relayRetry = window.setTimeout(
                      publishTrack,
                      5000 * attempts
                    )
                },
                () => {
                  if (!failed && !stopping && socket === ws) {
                    relaying = true
                    offset = 0
                    callbacks.audioNotice("")
                    callbacks.audioState?.("livekit")
                  }
                }
              )
            }
            publishTrack()
          }
          processor!.port.onmessage = ({ data }: { data: ArrayBuffer }) => {
            if (stopping || ws.readyState !== WebSocket.OPEN) return
            if (ws.bufferedAmount > bytesPerSecond * 2) {
              ws.send(JSON.stringify({ type: "Terminate" }))
              ws.close()
              return
            }
            lastFrame = Date.now()
            // Detect input level only. Background noise can also trigger this.
            const samples = new Int16Array(data)
            let power = 0
            for (const sample of samples) power += sample * sample
            const quiet = power <= samples.length * 256 ** 2
            if (!quiet) {
              if (lastFrame - lastSignal > 1500) audibleFrames = 0
              lastSignal = lastFrame
              audibleFrames++
            }
            ws.send(data)
            // Ask for a real final at a brief pause in a long phrase. Give
            // continuous speech a little longer, but don't wait for silence
            // indefinitely. Never send the revisable partial to translation.
            if (partialOrder > highestFinal && partialOrder > requestedEnd) {
              const elapsed = lastFrame - partialStart
              if (elapsed >= 5000 || (elapsed >= 3000 && quiet)) {
                ws.send(JSON.stringify({ type: "ForceEndpoint" }))
                requestedEnd = partialOrder
              }
            }
            if (relaying) return
            if (offset === 0) capturedAt = lastFrame - 100
            buffer.set(new Uint8Array(data), offset)
            offset += data.byteLength
            if (offset === bytesPerSecond) flush()
          }
        } else if (message?.type === "Turn") {
          const order = message.turn_order
          const text =
            typeof message.transcript === "string"
              ? message.transcript.trim()
              : ""
          if (!Number.isSafeInteger(order) || order <= highestFinal) return
          if (
            !/[\p{L}\p{N}]/u.test(text) ||
            /^(?:\[|\()(?:silence|music|noise|background noise|inaudible|applause|laughter)(?:\]|\))[.!?]?$/i.test(
              text
            )
          ) {
            if (message.end_of_turn === true) {
              highestFinal = order
              callbacks.draft("")
            }
            return
          }
          if (stopping && !message.end_of_turn) return
          audibleFrames = 0
          lastSpeech = Date.now()
          if (warned && !stopping) {
            warned = false
            callbacks.error("")
          }
          if (message.end_of_turn === true) {
            highestFinal = order
            callbacks.draft("")
            const first = message.words?.[0]?.start
            callbacks.final(
              text,
              streamId + ":" + order,
              Number.isFinite(first) ? began + first : lastSpeech
            )
          } else if (!stopping) {
            if (partialOrder !== order) {
              partialOrder = order
              const first = message.words?.[0]?.start
              partialStart = Number.isFinite(first) ? began + first : lastSpeech
            }
            callbacks.draft(text)
          }
        } else if (message?.type === "Termination" || message?.type === "Error")
          ws.close()
      }
    } catch {
      if (stopping || attempt !== generation) return
      if (retries > 0) return recover()
      fail(
        "Could not start a speech session. Check the connection, provider setup and session limit, or type below."
      )
    }
  }

  async function start() {
    callbacks.status?.("Connecting")
    window.addEventListener("pagehide", leave)
    try {
      context = new AudioContext({ sampleRate: 16000 })
      await context.resume()
      if (stopping) return
      if (context.sampleRate !== 16000) throw new Error()
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, sampleRate: 16000 },
      })
      if (stopping) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      stream.getAudioTracks()[0].onended = () =>
        fail("Microphone disconnected. Reconnect and start again.")
      await context.audioWorklet.addModule("/pcm-worklet.js")
      if (stopping) return
      processor = new AudioWorkletNode(context, "microphone-pcm", {
        channelCount: 1,
        channelCountMode: "explicit",
        numberOfOutputs: 0,
      })
      // Discard frames until Begin. Otherwise MessagePort queues samples
      // during token exchange and would send them all in a burst.
      processor.port.start()
      processor.onprocessorerror = () =>
        fail("Audio capture stopped. Restart the mic.")
      context.createMediaStreamSource(stream).connect(processor)
      callbacks.draft("Connecting…")
      lastSpeech = lastFrame = Date.now()
      watchdog = window.setInterval(() => {
        const now = Date.now()
        if (now >= deadline)
          fail("Speech time is up. Continue with typed captions.")
        else if (interruptedAt !== undefined) {
          if (now - interruptedAt >= 60000)
            fail(
              "Still offline after a minute. Start the service again when connected."
            )
        } else if (now - lastFrame > 30000)
          fail("Microphone stalled. Restart when connected.")
        else if (now - lastSpeech >= 120000)
          fail(
            "Mic stopped after two minutes without captions. Check the connection and restart the mic."
          )
        else if (now - lastSpeech >= 90000 && now - lastSignal > 10000)
          fail(
            "Mic stopped after 90 seconds without speech recognition. Check the selected mic and mute switch, then restart."
          )
        else if (
          now - lastSpeech >= 30000 &&
          audibleFrames >= 20 &&
          now - lastSignal < 1500 &&
          !warned &&
          socket?.readyState === WebSocket.OPEN
        ) {
          warned = true
          callbacks.error(
            "Mic audio detected. Still waiting for recognized speech. If you’re speaking, check the selected mic and input level."
          )
        }
      }, 1000)
      if (online) await connect()
      else recover()
    } catch (error) {
      fail(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow microphone access to speak, or type below."
          : "Could not open the microphone. Use HTTPS and a supported browser, or type below."
      )
    }
  }
  return { start, stop, setConnected }
}
