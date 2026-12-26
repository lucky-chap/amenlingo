import type { Language } from "./service"

const locales = { en: "en-US", fr: "fr-FR", es: "es-ES" }

export function createUtterance(text: string, lang: Language) {
  const utterance = new SpeechSynthesisUtterance(text)
  const voices = window.speechSynthesis.getVoices()
  const voice = voices.find(
    (v) => v.lang.toLowerCase().split(/[-_]/)[0] === lang
  )
  if (voices.length && !voice) throw new Error("Voice unavailable")
  utterance.lang = voice?.lang ?? locales[lang]
  if (voice) utterance.voice = voice
  return utterance
}

export type VoiceIssue = "blocked" | "unavailable"

// Each caption owns one utterance. A canceled voice may still fire its
// completion callback after the next language or caption has started.
export function narrate(
  text: string,
  lang: Language,
  advance: () => void,
  issue: (reason: VoiceIssue) => void
) {
  let utterance: SpeechSynthesisUtterance | undefined
  let timer: number | undefined
  let paused = false
  let endedWhilePaused = false

  function cancel() {
    clearTimeout(timer)
    if (!utterance) return
    utterance = undefined
    window.speechSynthesis.cancel()
    if (paused) window.speechSynthesis.resume()
    paused = false
  }

  function play() {
    if (utterance) {
      if (paused) {
        paused = false
        window.speechSynthesis.resume()
      }
      return
    }
    if (endedWhilePaused) {
      endedWhilePaused = false
      advance()
      return
    }
    try {
      const current = createUtterance(text, lang)
      utterance = current
      function fail(reason: VoiceIssue) {
        if (utterance !== current) return
        cancel()
        issue(reason)
      }
      current.onstart = () => {
        if (utterance === current) clearTimeout(timer)
      }
      current.onend = () => {
        if (utterance !== current) return
        clearTimeout(timer)
        utterance = undefined
        if (paused) {
          endedWhilePaused = true
          window.speechSynthesis.resume()
        } else advance()
      }
      current.onerror = (event) =>
        fail(event.error === "not-allowed" ? "blocked" : "unavailable")
      // Some browsers silently ignore speech until the first user gesture.
      // Never use this timeout to move the caption.
      timer = window.setTimeout(() => {
        if (!window.speechSynthesis.speaking) fail("blocked")
      }, 5000)
      window.speechSynthesis.speak(current)
    } catch (error) {
      cancel()
      issue(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "blocked"
          : "unavailable"
      )
    }
  }

  function pause() {
    if (!utterance || paused) return
    clearTimeout(timer)
    paused = true
    window.speechSynthesis.pause()
  }

  return { play, pause, cancel }
}

// Keep the same media element across captions so a listener's play gesture
// continues to authorize playback on browsers with per-element autoplay rules.
export function demoNarration(
  audio: HTMLAudioElement,
  src: string,
  text: string,
  lang: Language,
  advance: () => void,
  issue: (reason: VoiceIssue) => void
) {
  let active = true
  let playing = false
  let attempt = 0
  let timer: number | undefined
  let voice: ReturnType<typeof narrate> | undefined
  function detach() {
    clearTimeout(timer)
    audio.onended = null
    audio.onerror = null
    audio.onplaying = null
    audio.onwaiting = null
    audio.pause()
    audio.removeAttribute("src")
    audio.load()
  }
  function fallback() {
    if (!active || voice || !playing) return
    voice = narrate(text, lang, advance, issue)
    detach()
    voice.play()
  }
  function watchdog() {
    clearTimeout(timer)
    timer = window.setTimeout(fallback, 10000)
  }
  function play() {
    if (!active) return
    playing = true
    if (voice) return voice.play()
    const token = ++attempt
    if (!audio.getAttribute("src")) audio.src = src
    audio.onended = () => {
      if (!active || !playing || voice || !audio.ended) return
      playing = false
      clearTimeout(timer)
      advance()
    }
    audio.onerror = () => {
      if (audio.error) fallback()
    }
    audio.onwaiting = watchdog
    audio.onplaying = () => clearTimeout(timer)
    watchdog()
    audio.play().catch((error) => {
      if (!active || voice || token !== attempt) return
      if (error.name === "NotAllowedError") {
        clearTimeout(timer)
        playing = false
        issue("blocked")
      } else fallback()
    })
  }
  return {
    play,
    pause() {
      playing = false
      attempt++
      clearTimeout(timer)
      if (voice) voice.pause()
      else audio.pause()
    },
    cancel() {
      active = false
      if (voice) voice.cancel()
      else detach()
    },
  }
}
