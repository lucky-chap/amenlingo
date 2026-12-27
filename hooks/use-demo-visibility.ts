"use client"

import { useEffect, useState } from "react"

const key = "sermonbridge.hideFaith"

export function useDemoVisibility() {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    function refresh() {
      try {
        setHidden(localStorage.getItem(key) === "true")
      } catch {
        // Private browser storage is optional.
      }
    }
    refresh()
    window.addEventListener("storage", refresh)
    return () => window.removeEventListener("storage", refresh)
  }, [])
  function toggleDemos() {
    setHidden(!hidden)
    try {
      localStorage.setItem(key, String(!hidden))
    } catch {
      // Keep the preference for this page.
    }
  }
  return { hidden, toggleDemos }
}
