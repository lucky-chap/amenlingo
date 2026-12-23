import { ConvexError } from "convex/values"
import { report } from "./report"

export type OriginalClip = {
  streamId: string
  pcm: ArrayBuffer
  chunk: number
  capturedAt: number
}

const maxPending = 3
const maxWaiting = 4

// Convex sends mutations from a single client in order and handles reconnects.
// Keep unsent PCM here during a short stall, without blocking the STT socket.
export function originalUploads(
  upload: (clip: OriginalClip) => Promise<unknown>,
  notify: (message: string) => void
) {
  const waiting: OriginalClip[] = []
  let pending = 0
  let closed = false
  let problem = ""
  let nextSend = 0
  let timer: number | undefined
  let onIdle: (() => void) | undefined

  function whenIdle(done: () => void) {
    if (closed || (!pending && !waiting.length)) done()
    else onIdle = done
  }

  function update(message: string) {
    if (closed || message === problem) return
    if (message && !problem) report("Upload")
    problem = message
    notify(message)
  }

  function failed(error: unknown) {
    const reason = error instanceof ConvexError ? error.data : null
    if (reason === "Inactive microphone.") {
      update(
        "This English audio session expired or another mic took over. Restart the mic in one host tab."
      )
      cancel()
    } else if (reason === "Too many audio uploads.") {
      update(
        "The upload rate limit caused a gap in English audio. Captions continue."
      )
    } else {
      update(
        "An English clip failed to upload. Check your connection. Captions continue."
      )
    }
  }

  async function send(clip: OriginalClip) {
    pending++
    try {
      await upload(clip)
      if (!waiting.length && pending === 1) update("")
    } catch (error) {
      failed(error)
    } finally {
      pending--
      drain()
      if (!pending && !waiting.length) onIdle?.()
    }
  }

  function drain() {
    if (
      closed ||
      pending >= maxPending ||
      !waiting.length ||
      timer !== undefined
    )
      return
    // Pace catch-up so a reconnection does not cause another rate-limit burst.
    const delay = nextSend - Date.now()
    if (delay > 0) {
      timer = window.setTimeout(() => {
        timer = undefined
        drain()
      }, delay)
      return
    }
    const clip = waiting.shift()!
    if (waiting.length || pending === maxPending - 1)
      nextSend = Date.now() + 650
    void send(clip)
  }

  function enqueue(clip: OriginalClip) {
    if (closed) return
    if (waiting.length === maxWaiting) {
      waiting.shift()
      update(
        "English audio fell behind. An older clip was skipped to stay near live. Captions continue."
      )
    }
    waiting.push(clip)
    drain()
  }

  function cancel() {
    if (waiting.length && !problem)
      update("English audio stopped before all buffered clips could upload.")
    closed = true
    clearTimeout(timer)
    waiting.length = 0
  }

  return { enqueue, cancel, whenIdle }
}
