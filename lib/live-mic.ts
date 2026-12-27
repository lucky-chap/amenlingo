import { ConvexError } from "convex/values"
import { originalUploads, type OriginalClip } from "./original-uploads"
import { bytesPerSecond } from "./pcm"
import { report } from "./report"

export type FinalTurn = (text: string, id: string, capturedAt: number) => void
export type MicAudio = "connecting" | "livekit" | "clips"
export type TranscriptionStatus =
  "Idle" | "Connecting" | "Live" | "Reconnecting" | "Offline" | "Finishing"
export type MicStats = {
  interruptions: number
  closeCode?: number
  recoveryMs?: number
  captionMs?: number
  droppedMs: number
  bufferedMs: number
}
type Callbacks = {
  stats?: (stats: MicStats) => void
  status?: (status: TranscriptionStatus) => void
  token: (resume?: string) => Promise<{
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
  let resolveFinished!: () => void
  const finished = new Promise<void>((resolve) => {
    resolveFinished = resolve
  })
  let closed = false
  let retries = 0
  let offlineAt: number | undefined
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

  let sessionId: string | undefined
  const stats: MicStats = { interruptions: 0, droppedMs: 0, bufferedMs: 0 }
  const emit = () => callbacks.stats?.({ ...stats })
  const backlog: ArrayBuffer[] = []
  function queue(data: ArrayBuffer) {
    if (backlog.length >= 100) {
      backlog.shift()
      stats.droppedMs += 100
    }
    backlog.push(data)
    stats.bufferedMs = backlog.length * 100
    if (
      stats.bufferedMs === 100 ||
      (stats.bufferedMs % 1000 === 0 &&
        (backlog.length < 100 || stats.droppedMs % 1000 === 0))
    )
      emit()
  }
  let sendFrame: (data: ArrayBuffer, quiet: boolean) => void = queue

  // One English publisher and upload sequence for the entire capture.
  function startAudio(streamId: string, livekit?: boolean) {
    let chunk = 0
    let buffer = new Uint8Array(bytesPerSecond)
    let offset = 0
    let capturedAt = 0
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
    let relaying = false
    callbacks.audioState?.(livekit && callbacks.relay ? "connecting" : "clips")
    if (livekit && callbacks.relay) {
      const relay = callbacks.relay
      let attempts = 0
      function publishTrack() {
        if (stopping) return
        let failed = false
        closeRelay = relay(
          stream!.getAudioTracks()[0],
          streamId,
          () => {
            if (failed || stopping) return
            failed = true
            relaying = false
            callbacks.audioState?.("clips")
            callbacks.audioNotice(
              "LiveKit disconnected. English continues in short clips."
            )
            attempts++
            relayRetry = window.setTimeout(
              publishTrack,
              Math.min(30000, 5000 * attempts)
            )
          },
          () => {
            if (!failed && !stopping) {
              attempts = 0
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
      if (stopping) return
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
      sendFrame(data, quiet)
      if (relaying) return
      if (offset === 0) capturedAt = lastFrame - 100
      buffer.set(new Uint8Array(data), offset)
      offset += data.byteLength
      if (offset === bytesPerSecond) flush()
    }
  }

  function finish() {
    if (closed) return
    closed = true
    clearTimeout(drainTimer)
    clearTimeout(timer)
    if (backlog.length) {
      stats.droppedMs += backlog.length * 100
      backlog.length = 0
      stats.bufferedMs = 0
      emit()
    }
    uploads?.cancel()
    socket?.close()
    socket = undefined
    callbacks.status?.("Idle")
    callbacks.done()
    resolveFinished()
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
    generation++
    const previous = socket
    socket = undefined
    previous?.close()
    sendFrame = queue
    if (interruptedAt === undefined) {
      interruptedAt = Date.now()
      stats.interruptions++
      emit()
    }
    if (stableSince && Date.now() - stableSince >= 60000) retries = 0
    stableSince = 0
    if (!online) {
      callbacks.status?.("Offline")
      callbacks.draft("Offline. Waiting for the connection…")
      return
    }
    callbacks.status?.("Reconnecting")
    retries++
    callbacks.error(
      "Reconnecting transcription. The unfinished phrase may be missing."
    )
    callbacks.draft("Reconnecting…")
    timer = window.setTimeout(
      connect,
      Math.min(15000, 1000 * 2 ** (retries - 1))
    )
  }

  function setConnected(connected: boolean) {
    if (stopping || connected === online) return
    online = connected
    offlineAt = online ? undefined : Date.now()
    if (online) lastFrame = Date.now()
    if (!processor) return
    recover()
  }
  async function connect() {
    if (stopping || !online) return
    const attempt = ++generation
    try {
      const start = Date.now()
      const { token, streamId, seconds, livekit } =
        await callbacks.token(sessionId)
      if (stopping || attempt !== generation) return
      if (sessionId && sessionId !== streamId)
        return fail("Microphone session changed. Restart the microphone.")
      sessionId = streamId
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
      timer = window.setTimeout(recover, 10000)
      ws.onclose = (event) => {
        if (socket !== ws) return
        stats.closeCode = event?.code
        emit()
        recover()
      }
      ws.onerror = () => ws.close()

      let began = 0
      let congestedAt: number | undefined
      let highestFinal = -1
      let partialOrder = -1
      let partialStart = 0
      let requestedEnd = -1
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
          if (interruptedAt !== undefined)
            stats.recoveryMs = Date.now() - interruptedAt
          emit()
          interruptedAt = undefined
          callbacks.status?.("Live")
          began = stableSince = lastSpeech = lastFrame = Date.now()
          callbacks.draft("")
          if (!uploads) startAudio(streamId, livekit)
          began -= backlog.length * 100
          sendFrame = (data, quiet) => {
            if (ws.readyState !== WebSocket.OPEN) {
              queue(data)
              recover()
              return
            }
            // Keep the current turn alive through short upload stalls.
            if (ws.bufferedAmount > bytesPerSecond * 2) {
              congestedAt ??= lastFrame
              queue(data)
              if (lastFrame - congestedAt >= 2000) recover()
              return
            }
            congestedAt = undefined
            // Send at most two frames per tick while catching up.
            if (backlog.length) {
              ws.send(backlog.shift()!)
              if (backlog.length) {
                ws.send(backlog.shift()!)
                backlog.push(data)
              } else ws.send(data)
              stats.bufferedMs = backlog.length * 100
              if (stats.bufferedMs % 1000 === 0) emit()
            } else ws.send(data)
            // Ask for a real final at a brief pause in a long phrase. Give
            // continuous speech a little longer, but don't wait for silence
            // indefinitely. Never send the revisable partial to translation.
            if (
              !backlog.length &&
              partialOrder > highestFinal &&
              partialOrder > requestedEnd
            ) {
              const elapsed = lastFrame - partialStart
              if (elapsed >= 4000 || (elapsed >= 2500 && quiet)) {
                ws.send(JSON.stringify({ type: "ForceEndpoint" }))
                requestedEnd = partialOrder
              }
            }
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
            const at = Number.isFinite(first) ? began + first : lastSpeech
            stats.captionMs = Number.isFinite(first)
              ? Math.max(0, lastSpeech - at)
              : undefined
            emit()
            callbacks.final(text, streamId + ":" + attempt + ":" + order, at)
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
    } catch (error) {
      if (stopping || attempt !== generation) return
      if (
        error instanceof ConvexError &&
        error.data !==
          "Speech connection unavailable. Try again or type a caption." &&
        error.data !== "Microphone restart limit reached."
      )
        return fail(
          "Speech session unavailable or expired. Check host access and remaining time."
        )
      if (retries > 0 || error instanceof ConvexError) return recover()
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
        else if (online && uploads && now - lastFrame > 30000)
          fail("Microphone stalled. Restart when connected.")
        else if (interruptedAt !== undefined) {
          if (
            (!online || !uploads) &&
            now - (offlineAt ?? interruptedAt) >= 60000
          )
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
  return { start, stop, setConnected, finished }
}
