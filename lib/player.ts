import type { FunctionReturnType } from "convex/server"
import type { api } from "../convex/_generated/api"
import type { Language } from "./service"
import { report } from "./report"

export type Clips = FunctionReturnType<typeof api.audio.channel>
type Source = {
  node: AudioBufferSourceNode
  sequence: number
  at: number
  start: number
  end: number
}
type Mode = "off" | "paused" | "playing" | "buffering" | "blocked"
export type Playback = { mode: Mode; delay: number; gap: boolean }

export function nextClip(clips: Clips, cursor: number | undefined) {
  const clip =
    cursor === undefined ? clips.at(-1) : clips.find((c) => c.sequence > cursor)
  if (!clip) return
  const gap = cursor !== undefined && clip.sequence !== cursor + 1
  return { clip, gap }
}

// Never enqueue a whole subscription. Keep at most the playing clip and
// one successor. The subscription itself is a bounded, ordered window.
export class Player {
  private lang?: Language
  private clips: Clips = []
  private context?: AudioContext
  private cursor?: number
  private played: Partial<Record<Language, number>> = {}
  private sources: Source[] = []
  private loading?: AbortController
  private paused = false
  private gap = false
  private blocked = false
  private clock?: number
  private state: Playback = { mode: "off", delay: 0, gap: false }
  private listeners = new Set<() => void>()
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  snapshot = () => this.state

  update(lang: Language, clips: Clips | undefined) {
    if (this.lang !== lang) {
      this.clear()
      this.lang = lang
    }
    this.clips = clips ?? []
    this.pump()
  }

  private clear() {
    this.loading?.abort()
    this.loading = undefined
    for (const { node } of this.sources) {
      node.onended = null
      node.stop()
    }
    this.sources = []
    this.cursor = undefined
    this.gap = false
    this.blocked = false
  }

  close = () => {
    this.clear()
    window.clearInterval(this.clock)
    void this.context?.close().catch(() => {})
    this.context = undefined
    this.paused = false
    this.display()
  }

  play = () => {
    try {
      if (!this.context) {
        this.context = new AudioContext()
        this.clock = window.setInterval(() => this.display(), 500)
      }
      this.paused = false
      this.blocked = false
      const context = this.context
      void context
        .resume()
        .then(() => this.pump())
        .catch(() => {
          if (context === this.context) this.block()
        })
      this.pump()
    } catch {
      this.block()
    }
  }

  pause = () => {
    this.paused = true
    void this.context?.suspend().catch(() => this.close())
    this.display()
  }

  live = () => {
    if (
      this.sources[0]?.sequence !== this.clips.at(-1)?.sequence ||
      !this.sources.length
    )
      this.clear()
    this.gap = false
    this.play()
  }

  private block() {
    this.blocked = true
    report("Playback")
    this.display()
  }

  private display() {
    const context = this.context
    const current = this.sources[0]
    const mode = this.blocked
      ? "blocked"
      : !context
        ? "off"
        : this.paused
          ? "paused"
          : context.state !== "running"
            ? "blocked"
            : current
              ? "playing"
              : "buffering"
    const next = nextClip(this.clips, this.cursor)?.clip
    const at =
      current && context
        ? current.at + Math.max(0, context.currentTime - current.start) * 1000
        : next?.capturedAt
    const delay =
      at && context ? Math.max(0, Math.round((Date.now() - at) / 1000)) : 0
    if (current && this.lang && context && context.currentTime >= current.start)
      this.played[this.lang] = current.sequence
    if (
      this.state.mode === mode &&
      this.state.delay === delay &&
      this.state.gap === this.gap
    )
      return
    this.state = { mode, delay, gap: this.gap }
    for (const notify of this.listeners) notify()
  }

  private pump() {
    this.display()
    const ctx = this.context
    if (
      !ctx ||
      this.loading ||
      this.paused ||
      this.blocked ||
      this.sources.length >= 2 ||
      !this.lang
    )
      return
    const next = nextClip(this.clips, this.cursor)
    if (!next) return
    const { clip, gap } = next
    // Pin the first observed turn even if the provider is still working on it.
    if (this.cursor === undefined)
      this.cursor = Math.max(clip.sequence - 1, this.played[this.lang] ?? 0)
    if (clip.sequence <= this.cursor) return
    if (gap) {
      this.gap = true
      this.display()
    }
    if (clip.status === "queued" || clip.status === "generating") return
    if (!clip.url || clip.status !== "ready") {
      this.gap = true
      this.cursor = clip.sequence
      this.pump()
      return
    }
    const controller = new AbortController()
    this.loading = controller
    const timeout = window.setTimeout(() => controller.abort(), 10000)
    void fetch(clip.url, { signal: controller.signal, credentials: "omit" })
      .then((response) => {
        if (!response.ok) throw new Error()
        return response.arrayBuffer()
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => {
        if (controller !== this.loading) return
        const node = ctx.createBufferSource()
        node.buffer = buffer
        node.connect(ctx.destination)
        const start = Math.max(ctx.currentTime, this.sources.at(-1)?.end ?? 0)
        node.onended = () => {
          if (this.sources[0]?.node !== node) return
          if (this.lang) this.played[this.lang] = clip.sequence
          this.sources.shift()
          this.pump()
        }
        node.start(start)
        this.sources.push({
          node,
          start,
          end: start + buffer.duration,
          sequence: clip.sequence,
          at: clip.capturedAt,
        })
      })
      .catch(() => {
        if (controller !== this.loading) return
        this.gap = true
        report("Playback")
      })
      .finally(() => {
        clearTimeout(timeout)
        if (controller !== this.loading) return
        this.loading = undefined
        this.cursor = clip.sequence
        this.pump()
      })
  }
}
