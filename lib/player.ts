import type { FunctionReturnType } from "convex/server"
import type { api } from "../convex/_generated/api"
import type { Language } from "./service"
import { report } from "./report"

export type Clips = FunctionReturnType<typeof api.audio.channel>
type Download = {
  clip: Clips[number]
  controller: AbortController
  buffer?: AudioBuffer | null
}
type Source = {
  node: AudioBufferSourceNode
  sequence: number
  at: number
  start: number
  end: number
}
type Mode = "off" | "paused" | "playing" | "buffering" | "blocked"
export type Playback = {
  turn?: number
  mode: Mode
  delay: number
  gap: boolean
}

export function nextClip(clips: Clips, cursor: number | undefined) {
  const clip =
    cursor === undefined ? clips.at(-1) : clips.find((c) => c.sequence > cursor)
  if (!clip) return
  const gap = cursor !== undefined && clip.sequence !== cursor + 1
  return { clip, gap }
}

// Schedule at most two sources. For one-second microphone clips we can
// also download a third clip while the previous two are playing or loading.
export class Player {
  private lang?: Language
  private clips: Clips = []
  private context?: AudioContext
  private cursor?: number
  private completedTranslation = 0
  private played: Partial<Record<Language, number>> = {}
  private sources: Source[] = []
  private downloads: Download[] = []
  private paused = false
  private gapAfter?: number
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

  update(lang: Language, clips: Clips | undefined, firstTurn = 0) {
    if (this.lang !== lang) {
      this.clear()
      this.lang = lang
      if (firstTurn && lang !== "en" && this.context)
        this.cursor = Math.max(firstTurn - 1, this.completedTranslation)
    }
    this.clips = clips ?? []
    this.pump()
  }

  private clear() {
    for (const { controller } of this.downloads) controller.abort()
    this.downloads = []
    for (const { node } of this.sources) {
      node.onended = null
      node.stop()
    }
    this.sources = []
    this.cursor = undefined
    this.gapAfter = undefined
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
    this.gapAfter = undefined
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
    const next =
      this.downloads[0]?.clip ?? nextClip(this.clips, this.cursor)?.clip
    const at =
      current && context
        ? current.at + Math.max(0, context.currentTime - current.start) * 1000
        : next?.capturedAt
    const delay =
      at && context ? Math.max(0, Math.round((Date.now() - at) / 1000)) : 0
    if (current && this.lang && context && context.currentTime >= current.start)
      this.played[this.lang] = current.sequence
    const turn = this.lang === "en" ? undefined : current?.sequence
    if (
      this.state.turn === turn &&
      this.state.mode === mode &&
      this.state.delay === delay &&
      this.state.gap === (this.gapAfter !== undefined)
    )
      return
    this.state = { turn, mode, delay, gap: this.gapAfter !== undefined }
    for (const notify of this.listeners) notify()
  }

  private pump() {
    const ctx = this.context
    if (
      !ctx ||
      ctx.state !== "running" ||
      this.paused ||
      this.blocked ||
      !this.lang
    )
      return this.display()

    // Completion order is independent of playback order. Only consume the head.
    while (this.sources.length < 2 && this.downloads[0]?.buffer !== undefined) {
      const { clip, buffer } = this.downloads.shift()!
      try {
        if (!buffer) throw new Error()
        this.schedule(ctx, clip, buffer)
      } catch {
        this.gapAfter = Math.max(this.gapAfter ?? 0, clip.sequence)
        report("Playback")
      }
    }

    const limit = this.lang === "en" ? 3 : 2
    while (this.sources.length + this.downloads.length < limit) {
      if (this.lang !== "en" && this.downloads.length) break
      const next = nextClip(this.clips, this.cursor)
      if (!next) break
      const { clip, gap } = next
      // Pin the first observed turn even if the provider is still working on it.
      if (this.cursor === undefined)
        this.cursor = Math.max(
          clip.sequence - 1,
          this.played[this.lang] ?? 0,
          this.lang === "en" ? 0 : this.completedTranslation
        )
      if (clip.sequence <= this.cursor) break
      if (gap) this.gapAfter = clip.sequence - 1
      if (clip.status === "queued" || clip.status === "generating") break
      this.cursor = clip.sequence
      if (!clip.url || clip.status !== "ready") {
        this.gapAfter = Math.max(this.gapAfter ?? 0, clip.sequence)
        continue
      }
      const download: Download = { clip, controller: new AbortController() }
      this.downloads.push(download)
      void this.load(ctx, download, clip.url)
    }
    this.display()
  }

  private async load(ctx: AudioContext, download: Download, url: string) {
    const { controller } = download
    // Translated WAVs cover an entire spoken turn, English clips at most one second.
    const timeout = window.setTimeout(
      () => controller.abort(),
      this.lang === "en" ? 10000 : 25000
    )
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        credentials: "omit",
      })
      if (!response.ok) throw new Error()
      download.buffer = await ctx.decodeAudioData(await response.arrayBuffer())
    } catch {
      download.buffer = null
    } finally {
      clearTimeout(timeout)
      if (this.downloads.includes(download)) this.pump()
    }
  }

  private schedule(
    ctx: AudioContext,
    clip: Clips[number],
    buffer: AudioBuffer
  ) {
    const node = ctx.createBufferSource()
    node.buffer = buffer
    node.connect(ctx.destination)
    const start = Math.max(ctx.currentTime, this.sources.at(-1)?.end ?? 0)
    node.onended = () => {
      if (this.sources[0]?.node !== node) return
      if (this.lang) this.played[this.lang] = clip.sequence
      if (this.lang && this.lang !== "en")
        this.completedTranslation = Math.max(
          this.completedTranslation,
          clip.sequence
        )
      if (this.gapAfter !== undefined && clip.sequence > this.gapAfter)
        this.gapAfter = undefined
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
  }
}
