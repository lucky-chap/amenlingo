import type { FunctionReturnType } from "convex/server"
import type { api } from "../convex/_generated/api"
import type { Language } from "./service"
import { catchUpRate, compressSpeech, type ListeningMode } from "./catch-up"
import { report } from "./report"

export type Clips = FunctionReturnType<typeof api.audio.channel>
type Download = {
  clip: Clips[number]
  final: boolean
  index: number
  requested: number
  decoded?: number
  controller: AbortController
  buffer?: AudioBuffer | null
}
type Source = {
  node: AudioBufferSourceNode
  sequence: number
  speed: number
  at: number
  start: number
  end: number
}
type Mode = "off" | "paused" | "playing" | "buffering" | "blocked"
export type Playback = {
  listening: ListeningMode
  speed: number
  skipped: number
  recovery?: { lang: Language; after: number }
  settledThrough?: number
  interpreting?: boolean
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

// Overlap recovery pages by half a window so prefetch can cross page
// boundaries without opening a new subscription on every completed turn.
export function recoveryPage(
  lang: Language,
  latest: Clips | undefined,
  recovery: Playback["recovery"],
  firstTurn: number
) {
  if (lang === "en" || !latest?.length) return
  const after = recovery?.lang === lang ? recovery.after : firstTurn - 1
  if (after >= 0 && latest[0].sequence > after + 1)
    return Math.floor(after / 12) * 12
}

// Schedule at most two sources. For one-second microphone clips we can
// also download a third clip while the previous two are playing or loading.
export class Player {
  private lang?: Language
  private clips: Clips = []
  private joinedEmpty = false
  private context?: AudioContext
  private liveSource?: MediaStreamAudioSourceNode
  private liveId?: string
  private cursor?: number
  private part = 0
  private intro?: { sequence: number; duration: number }
  private completedTranslation = 0
  private played: Partial<Record<Language, number>> = {}
  private sources: Source[] = []
  private downloads: Download[] = []
  private prefetchUntil = 0
  private paused = false
  private gapAfter?: number
  private blocked = false
  private clock?: number
  private feed: Clips = []
  private listening: ListeningMode = "everything"
  private skipped = 0
  private state: Playback = {
    listening: "everything",
    speed: 1,
    skipped: 0,
    mode: "off",
    delay: 0,
    gap: false,
  }
  private listeners = new Set<() => void>()
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  snapshot = () => this.state

  setListening = (mode: ListeningMode) => {
    if (this.listening === mode) return
    this.listening = mode
    this.skipped = 0
    this.pump()
  }

  update(
    lang: Language,
    clips: Clips | undefined,
    firstTurn = 0,
    liveId?: string,
    feed = clips
  ) {
    this.feed = feed ?? []
    if (this.lang !== lang || this.liveId !== liveId) {
      this.liveId = liveId
      this.clear()
      this.lang = lang
      if (firstTurn && lang !== "en" && this.context)
        this.cursor = Math.max(
          firstTurn - 1,
          this.completedTranslation,
          this.played[lang] ?? 0
        )
    }
    const last = clips?.at(-1)
    if (
      last &&
      this.cursor === last.sequence &&
      this.gapAfter === last.sequence &&
      this.clips.at(-1)?.status === "failed" &&
      last.status !== "failed" &&
      this.lang !== "en" &&
      this.completedTranslation < last.sequence &&
      !this.clips.at(-1)?.parts?.length
    ) {
      this.cursor = last.sequence - 1
      this.gapAfter = undefined
    }
    // Joining an empty room establishes a position even before turn one.
    this.joinedEmpty = lang !== "en" && clips?.length === 0
    this.clips = clips ?? []
    this.pump()
  }

  attachLive(track: MediaStreamTrack | null) {
    this.liveSource?.disconnect()
    this.liveSource = undefined
    if (track && this.context && this.liveId && this.lang === "en") {
      this.liveSource = this.context.createMediaStreamSource(
        new MediaStream([track])
      )
      this.liveSource.connect(this.context.destination)
    }
    this.display()
  }

  // AI keeps playing until a usable French microphone arrives. While it is
  // attached, advance the playback floor even though clips are never scheduled.
  interpret(track: MediaStreamTrack | null) {
    if (this.lang !== "fr") return
    if (!track) {
      if (!this.liveSource) return
      this.liveSource.disconnect()
      this.liveSource = undefined
      this.cursor = this.played.fr
      this.pump()
      return
    }
    const ctx = this.context
    if (!ctx || this.paused || this.blocked || track.readyState === "ended")
      return
    const source = ctx.createMediaStreamSource(new MediaStream([track]))
    this.clear()
    this.liveSource = source
    source.connect(ctx.destination)
    this.pump()
  }

  private clear() {
    this.skipped = 0
    this.liveSource?.disconnect()
    this.liveSource = undefined
    for (const { controller } of this.downloads) controller.abort()
    this.downloads = []
    for (const { node } of this.sources) {
      node.onended = null
      node.stop()
    }
    this.prefetchUntil = 0
    this.sources = []
    this.cursor = undefined
    this.part = 0
    this.intro = undefined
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

  live = (feed = this.clips) => {
    if (this.liveId || this.liveSource) return this.play()
    this.clips = feed
    const latest = feed.at(-1)?.sequence
    if (
      this.sources[0]?.sequence !== latest &&
      !(this.part && this.cursor !== undefined && this.cursor + 1 === latest)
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
            : current || this.liveSource
              ? "playing"
              : "buffering"
    const interpreting = !!this.liveSource && this.lang === "fr"
    const next = interpreting
      ? undefined
      : (this.downloads[0]?.clip ?? nextClip(this.clips, this.cursor)?.clip)
    const at =
      current && context
        ? current.at +
          Math.max(0, context.currentTime - current.start) *
            current.speed *
            1000
        : next?.capturedAt
    const delay =
      at && context ? Math.max(0, Math.round((Date.now() - at) / 1000)) : 0
    if (current && this.lang && context && context.currentTime >= current.start)
      this.played[this.lang] = current.sequence
    const turn =
      this.lang === "en"
        ? undefined
        : (current?.sequence ??
          (this.part || this.downloads[0]?.index ? next?.sequence : undefined))
    const settledThrough =
      !current && !this.downloads.length && !this.part ? this.cursor : undefined
    // The scheduling cursor can already include two unplayed turns.
    const pending = current?.sequence ?? this.downloads[0]?.clip.sequence
    const after = pending === undefined ? this.cursor : pending - 1
    const recovery =
      this.lang && this.lang !== "en" && !interpreting && after !== undefined
        ? { lang: this.lang, after }
        : undefined
    const speed = current?.speed ?? 1
    if (
      this.state.speed === speed &&
      this.state.listening === this.listening &&
      this.state.skipped === this.skipped &&
      this.state.recovery?.lang === recovery?.lang &&
      this.state.recovery?.after === recovery?.after &&
      this.state.settledThrough === settledThrough &&
      !!this.state.interpreting === interpreting &&
      this.state.turn === turn &&
      this.state.mode === mode &&
      this.state.delay === delay &&
      this.state.gap === (this.gapAfter !== undefined)
    )
      return
    this.state = {
      speed,
      listening: this.listening,
      skipped: this.skipped,
      recovery,
      settledThrough,
      interpreting,
      turn,
      mode,
      delay,
      gap: this.gapAfter !== undefined,
    }
    for (const notify of this.listeners) notify()
  }

  private pump() {
    const ctx = this.context
    if (this.liveSource && this.lang === "fr") {
      this.played.fr = Math.max(
        this.played.fr ?? 0,
        this.clips.at(-1)?.sequence ?? 0
      )
      this.cursor = this.played.fr
      return this.display()
    }
    if (
      !ctx ||
      ctx.state !== "running" ||
      this.paused ||
      this.blocked ||
      !this.lang
    )
      return this.display()

    if (this.joinedEmpty && this.cursor === undefined)
      this.cursor = Math.max(
        this.completedTranslation,
        this.played[this.lang] ?? 0
      )

    // Completion order is independent of playback order. Only consume the head.
    while (this.sources.length < 2 && this.downloads[0]?.buffer !== undefined) {
      const download = this.downloads.shift()!
      const { clip, buffer } = download
      try {
        if (!buffer) throw new Error()
        this.schedule(ctx, download, buffer)
      } catch {
        // Some browsers cannot decode a partial MP3. The full file is next.
        if (!download.final && clip.inlineMp3) continue
        this.gapAfter = Math.max(this.gapAfter ?? 0, clip.sequence)
        report("Playback")
      }
    }

    const limit =
      this.lang === "en" || this.part || ctx.currentTime < this.prefetchUntil
        ? 3
        : 2
    while (this.sources.length + this.downloads.length < limit) {
      // Downloads may overlap. Only the head of the queue can start playback.
      const next = nextClip(this.clips, this.cursor)
      if (!next) break
      // Never interrupt a source, a download or an unfinished multipart turn.
      // Compare capture times so a quiet room cannot trigger a jump.
      if (
        this.listening === "live" &&
        this.lang !== "en" &&
        !this.part &&
        this.cursor !== undefined
      ) {
        const target = this.feed.findLast((c) => c.status === "ready")
        if (
          target &&
          target.sequence > next.clip.sequence &&
          target.capturedAt - next.clip.capturedAt > 30000
        ) {
          this.skipped += target.sequence - next.clip.sequence
          this.cursor = target.sequence - 1
          this.clips = this.feed
          continue
        }
      }
      const { clip, gap } = next
      // Pin the first observed turn even if the provider is still working on it.
      if (this.cursor === undefined)
        this.cursor = Math.max(
          clip.sequence - 1,
          this.played[this.lang] ?? 0,
          this.lang === "en" ? 0 : this.completedTranslation
        )
      if (clip.sequence <= this.cursor) break
      if (gap) {
        this.gapAfter = clip.sequence - 1
        this.cursor = clip.sequence - 1
        this.part = 0
      }
      // Keep the turn pinned until the last file arrives. Subscription updates
      // contain the entire prefix, so consume each part index exactly once.
      const index = this.part
      const preview = !index && clip.status === "generating" && !!clip.inlineMp3
      const final = !preview && index >= (clip.parts?.length ?? 0)
      if (final && (clip.status === "queued" || clip.status === "generating"))
        break
      const url = final ? clip.url : clip.parts?.[index]
      if (final) {
        this.cursor = clip.sequence
        this.part = 0
      } else this.part++
      if ((!url && !clip.inlineMp3) || (final && clip.status !== "ready")) {
        this.gapAfter = Math.max(this.gapAfter ?? 0, clip.sequence)
        continue
      }
      const download: Download = {
        clip,
        index,
        final,
        requested: Date.now(),
        controller: new AbortController(),
      }
      this.downloads.push(download)
      void this.load(ctx, download, url)
    }
    this.display()
  }

  private async load(
    ctx: AudioContext,
    download: Download,
    url?: string | null,
    retryOffline = true
  ): Promise<void> {
    const { controller } = download
    // Translated WAVs cover an entire spoken turn, English clips at most one second.
    const translated = this.lang !== "en"
    const startTimeout = () =>
      window.setTimeout(() => controller.abort(), translated ? 25000 : 10000)
    let timeout = translated ? undefined : startTimeout()
    try {
      const inline = download.clip.inlineMp3
      if (inline) {
        // decodeAudioData detaches its argument. Keep Convex's cached data intact.
        try {
          download.buffer = await ctx.decodeAudioData(inline.slice(0))
          download.decoded = Date.now()
          return
        } catch {
          if (!url || controller.signal.aborted) throw new Error()
        }
      }
      if (!url) throw new Error()
      // Offline time does not consume the translated download budget.
      // Closing or switching channels still cancels the wait.
      const signal = controller.signal
      if (globalThis.navigator?.onLine === false && !signal.aborted) {
        await new Promise<void>((resolve) => {
          const resume = () => {
            window.removeEventListener("online", resume)
            signal.removeEventListener("abort", resume)
            resolve()
          }
          signal.addEventListener("abort", resume)
          window.addEventListener("online", resume)
        })
      }
      if (signal.aborted) throw new Error()
      if (translated) timeout = startTimeout()
      const response = await fetch(url, {
        signal: controller.signal,
        credentials: "omit",
      })
      if (!response.ok) throw new Error()
      download.buffer = await ctx.decodeAudioData(await response.arrayBuffer())
      download.decoded = Date.now()
    } catch {
      // A connection can drop after fetch starts. Keep the same queue entry
      // and retry once on reconnect, unless the listener cancelled it.
      if (
        translated &&
        retryOffline &&
        !controller.signal.aborted &&
        globalThis.navigator?.onLine === false
      ) {
        clearTimeout(timeout)
        return this.load(ctx, download, url, false)
      }
      download.buffer = null
    } finally {
      clearTimeout(timeout)
      if (this.downloads.includes(download)) this.pump()
    }
  }

  private schedule(ctx: AudioContext, download: Download, buffer: AudioBuffer) {
    const { clip, index, final } = download
    // Decode the full stream with its encoder history, then skip precisely
    // the samples already scheduled on this device, including decoder delay.
    let skip =
      final && this.intro?.sequence === clip.sequence ? this.intro.duration : 0
    const offset = index && clip.parts ? 1 + (index - 1) * 3 : skip
    const at = clip.capturedAt + offset * 1000
    const backlog = (this.feed.at(-1)?.capturedAt ?? at) - at
    let speed = 1
    if (
      this.lang !== "en" &&
      (final || !clip.inlineMp3) &&
      buffer.numberOfChannels === 1 &&
      backlog > 6000
    ) {
      const remaining = buffer
        .getChannelData(0)
        .subarray(Math.round(skip * buffer.sampleRate))
      const samples = compressSpeech(
        remaining,
        buffer.sampleRate,
        catchUpRate(this.listening, backlog)
      )
      if (samples.length < remaining.length) {
        speed = remaining.length / samples.length
        buffer = ctx.createBuffer(1, samples.length, buffer.sampleRate)
        buffer.getChannelData(0).set(samples)
        skip = 0
      }
    }
    const node = ctx.createBufferSource()
    node.buffer = buffer
    node.connect(ctx.destination)
    const start = Math.max(ctx.currentTime, this.sources.at(-1)?.end ?? 0)
    node.onended = () => {
      if (this.sources[0]?.node !== node) return
      if (this.lang) this.played[this.lang] = clip.sequence
      if (final && this.lang && this.lang !== "en")
        this.completedTranslation = Math.max(
          this.completedTranslation,
          clip.sequence
        )
      if (this.gapAfter !== undefined && clip.sequence > this.gapAfter)
        this.gapAfter = undefined
      this.sources.shift()
      // A pending download missed the playback boundary. Give subsequent
      // turns one extra slot without adding startup delay.
      if (!this.sources.length && this.downloads.length)
        this.prefetchUntil = ctx.currentTime + 30
      this.pump()
    }
    let duration = Math.max(0, buffer.duration - skip)
    if (!final && clip.inlineMp3) {
      // The last decoded samples can differ when a resampler runs out of
      // input. Leave one 24 ms frame for the complete decode.
      duration = Math.max(0, duration - 0.024)
      node.start(start, 0, duration)
      this.intro = { sequence: clip.sequence, duration }
    } else if (skip) node.start(start, skip)
    else node.start(start)
    if (final) this.intro = undefined
    this.sources.push({
      node,
      start,
      end: start + duration,
      speed,
      sequence: clip.sequence,
      at,
    })
    if (
      !index &&
      this.lang !== "en" &&
      clip.publishedAt &&
      clip.playableAt &&
      download.decoded
    ) {
      const translated = clip.translatedAt ?? clip.publishedAt
      const scheduled =
        Date.now() + Math.round((start - ctx.currentTime) * 1000)
      const name = "amenlingo-narration"
      try {
        performance.clearMeasures?.(name)
        performance.measure?.(name, {
          start: performance.now(),
          duration: 0,
          detail: {
            captureToPublishMs: Math.round(clip.publishedAt - clip.capturedAt),
            translationMs: Math.round(translated - clip.publishedAt),
            firstAudioMs: clip.playableAt - translated,
            deliveryAndWaitMs: download.requested - clip.playableAt,
            fetchDecodeMs: download.decoded - download.requested,
            queueMs: scheduled - download.decoded,
            totalMs: scheduled - clip.capturedAt,
          },
        })
      } catch {
        // Older browsers may not support User Timing details.
      }
    }
  }
}
