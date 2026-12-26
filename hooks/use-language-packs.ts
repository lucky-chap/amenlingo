import { useEffect, useRef, useState } from "react"
import {
  packAvailability,
  loadTranslators,
  type Translators,
} from "@/lib/translation"

type Mode =
  "checking" | "download" | "loading" | "ready" | "unsupported" | "failed"

export function useLanguagePacks(enabled = true) {
  const translators = useRef<Translators | null>(null)
  const request = useRef<AbortController | null>(null)
  const [mode, setMode] = useState<Mode>("checking")
  const [missing, setMissing] = useState<string[]>([])
  async function prepare(controller: AbortController) {
    request.current = controller
    const timer = setTimeout(() => controller.abort(), 180000)
    try {
      const packs = await loadTranslators(controller.signal)
      if (request.current !== controller || controller.signal.aborted) {
        packs.fr.destroy()
        packs.es.destroy()
        return
      }
      translators.current = packs
      setMode("ready")
    } catch {
      if (request.current === controller) setMode("failed")
    } finally {
      clearTimeout(timer)
    }
  }
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    request.current = controller
    void packAvailability().then((result) => {
      if (controller.signal.aborted) return
      if (!result) {
        setMode("unsupported")
        return
      }
      if (result.length) {
        setMissing(result)
        setMode("download")
        return
      }
      void prepare(controller)
    })
    return () => {
      controller.abort()
      setMode("checking")
      request.current?.abort()
      request.current = null
      translators.current?.fr.destroy()
      translators.current?.es.destroy()
      translators.current = null
    }
  }, [enabled])
  function download() {
    if (mode === "loading") {
      request.current?.abort()
      request.current = null
      setMode("download")
      return
    }
    setMode("loading")
    // Keep create() inside the click so the browser can authorize a download.
    void prepare(new AbortController())
  }
  return { mode, missing, translators, download }
}
