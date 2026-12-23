import { useEffect, useEffectEvent, useRef, useState } from "react"
import type { Caption, Language } from "@/lib/service"
import { createUtterance } from "@/lib/narration"

export function useSpeech(captions: Caption[], language: Language) {
  const [listening, setListening] = useState(false)
  const [failed, setFailed] = useState(false)
  const [completed, setCompleted] = useState(0)
  const busy = useRef(false)
  const cursor = useRef(0)
  const generation = useRef(0)

  function cancel() {
    busy.current = false
    generation.current++
    window.speechSynthesis?.cancel()
  }

  function speak(caption: Caption, lang: Language) {
    const text = caption[lang]
    if (!text) return // A shared translation can arrive after the English caption.
    busy.current = true
    cursor.current = caption.sequence
    const id = generation.current
    function fail() {
      if (generation.current !== id) return
      cancel()
      setListening(false)
      setFailed(true)
    }
    try {
      const synth = window.speechSynthesis
      const utterance = createUtterance(text, lang)
      utterance.onerror = fail
      utterance.onend = () => {
        if (generation.current !== id) return
        busy.current = false
        setCompleted((n) => n + 1)
      }
      synth.speak(utterance)
    } catch {
      fail()
    }
  }

  function start(lang: Language) {
    cancel()
    setFailed(false)
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setFailed(true)
      return
    }
    setListening(true)
    const latest = captions.at(-1)
    cursor.current = latest ? latest.sequence - 1 : 0
    if (latest) speak(latest, lang)
  }

  function stop() {
    cancel()
    setListening(false)
    setFailed(false)
  }

  const speakIncoming = useEffectEvent(speak)
  useEffect(() => cancel, [])
  useEffect(() => {
    if (!listening || busy.current) return
    // Only one utterance at a time. The bounded caption window is the queue.
    const next = captions.find(
      (c) => c.sequence > cursor.current && c[language]
    )
    if (next) speakIncoming(next, language)
  }, [captions, language, listening, completed])

  return { listening, failed, start, stop }
}
