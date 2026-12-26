import { translationEngine, type TranslationEngine } from "@/lib/translation"
import { useConvex, useConvexConnectionState, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"

export function HostSettings() {
  const client = useConvex()
  const { isWebSocketConnected } = useConvexConnectionState()
  const settings = useQuery(api.rooms.settings)
  const hostname = new URL(client.url).hostname
  const backend = ["localhost", "127.0.0.1", "[::1]"].includes(hostname)
    ? "Local Convex"
    : hostname.endsWith(".convex.cloud")
      ? "Convex Cloud"
      : "Convex"
  return (
    <p className="muted" role="status">
      {backend} ·{" "}
      {!settings || !isWebSocketConnected
        ? "Connecting…"
        : `Mic ${settings.speech ? "enabled" : "unavailable"}`}
      {isWebSocketConnected &&
        settings?.translation &&
        " · Cloudflare AI enabled"}
      {isWebSocketConnected &&
        settings &&
        settings.livekit !== undefined &&
        (settings.livekit
          ? " · LiveKit enabled"
          : " · LiveKit off · Short clips available")}
    </p>
  )
}

export function TranslationSettings({
  engine,
  change,
  configured,
  disabled,
}: {
  engine: TranslationEngine
  change: (engine: TranslationEngine) => void
  configured: boolean
  disabled?: boolean
}) {
  return (
    <div className="translation-settings">
      <label>
        Translation engine
        <select
          value={engine}
          disabled={disabled}
          onChange={(event) => change(translationEngine(event.target.value))}
        >
          <option value="auto">Automatic (recommended)</option>
          <option value="cloud" disabled={!configured}>
            Cloudflare AI{!configured && " (unavailable)"}
          </option>
          <option value="device">On-device AI</option>
        </select>
      </label>
      <p className="muted">
        {engine === "device"
          ? "Translate in this browser only. Both language packs are required for live speech."
          : engine === "cloud"
            ? "Send English captions to Cloudflare Workers AI for translation. No browser packs required."
            : configured
              ? "Use browser translation first. If a pack or translation is unavailable, send the English caption to Cloudflare for the missing translation."
              : "Cloudflare is unavailable. Live translation requires both browser language packs."}
      </p>
    </div>
  )
}
