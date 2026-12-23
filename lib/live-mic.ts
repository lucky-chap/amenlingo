import { bytesPerSecond } from "./pcm"
import { report } from "./report"

export type FinalTurn = (text: string, id: string, capturedAt: number) => void
type Callbacks = {
  token: () => Promise<{ token: string; streamId: string; seconds: number }>
  upload: (args: {
    streamId: string
    pcm: ArrayBuffer
    chunk: number
    capturedAt: number
  }) => Promise<unknown>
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
  let uploads = 0
  let flush = () => {}
  let timer: number | undefined
  let watchdog: number | undefined
  let deadline = Infinity
  let lastFrame = Date.now()
  let lastSpeech = Date.now()
  let uploadWarning = false

  function finish() {
    if (closed) return
    closed = true
    clearTimeout(timer)
    socket?.close()
    socket = undefined
    callbacks.done()
  }

  function stop(immediate = false) {
    if (stopping) {
      if (immediate) finish()
      return
    }
    stopping = true
    clearTimeout(timer)
    clearInterval(watchdog)
    window.removeEventListener("pagehide", leave)
    processor?.port.close()
    processor?.disconnect()
    stream?.getTracks().forEach((t) => t.stop())
    void context?.close().catch(() => {})
    if (!immediate) flush()
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "Terminate" }))
      // Leave room for a last final turn and the Termination acknowledgement.
      if (!immediate) {
        callbacks.draft("Finishing…")
        timer = window.setTimeout(finish, 2500)
        return
      }
    }
    finish()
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
    if (stopping) return finish()
    clearTimeout(timer)
    if (processor) processor.port.onmessage = null
    flush()
    flush = () => {}
    socket = undefined
    if (++retries > 3)
      return fail("Speech disconnected. Restart the mic or type below.")
    callbacks.error("Reconnecting the mic. Some speech may be missing.")
    callbacks.draft("Reconnecting…")
    timer = window.setTimeout(connect, 1000 * 2 ** (retries - 1))
  }

  async function connect() {
    if (stopping) return
    try {
      const start = Date.now()
      const { token, streamId, seconds } = await callbacks.token()
      if (stopping) return
      deadline = Math.min(deadline, start + seconds * 1000)
      const params = new URLSearchParams({
        token,
        speech_model: "assemblyai-stt-3-7-realtime",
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
      const warn = () => {
        if (uploadWarning || closed) return
        uploadWarning = true
        callbacks.error(
          "Some English audio could not be uploaded. Captions continue."
        )
        report("Upload")
      }
      flush = () => {
        if (!offset) return
        chunk++
        if (uploads >= 3) warn()
        else {
          uploads++
          void callbacks
            .upload({
              streamId,
              chunk,
              capturedAt,
              pcm: buffer.buffer.slice(0, offset),
            })
            .catch(warn)
            .finally(() => {
              uploads--
            })
        }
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
          began = lastFrame = Date.now()
          callbacks.draft("")
          processor!.port.onmessage = ({ data }: { data: ArrayBuffer }) => {
            if (stopping || ws.readyState !== WebSocket.OPEN) return
            if (ws.bufferedAmount > bytesPerSecond * 2) {
              ws.send(JSON.stringify({ type: "Terminate" }))
              ws.close()
              return
            }
            lastFrame = Date.now()
            ws.send(data)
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
          if (!text || !Number.isSafeInteger(order) || order <= highestFinal)
            return
          lastSpeech = Date.now()
          if (message.end_of_turn === true) {
            highestFinal = order
            callbacks.draft("")
            const first = message.words?.[0]?.start
            callbacks.final(
              text,
              streamId + ":" + order,
              Number.isFinite(first) ? began + first : lastSpeech
            )
          } else if (!stopping) callbacks.draft(text)
        } else if (message?.type === "Termination" || message?.type === "Error")
          ws.close()
      }
    } catch {
      if (stopping) return
      fail(
        "Could not start a speech session. Check the connection, provider setup and session limit, or type below."
      )
    }
  }

  async function start() {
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
        else if (now - lastSpeech > 90000)
          fail(
            "Mic stopped after 90 seconds without speech. Restart when ready."
          )
        else if (now - lastFrame > 30000)
          fail("Microphone stalled. Restart when connected.")
      }, 1000)
      await connect()
    } catch (error) {
      fail(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow microphone access to speak, or type below."
          : "Could not open the microphone. Use HTTPS and a supported browser, or type below."
      )
    }
  }
  return { start, stop }
}
