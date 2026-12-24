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
      {!isWebSocketConnected
        ? "Connecting…"
        : !settings
          ? "Checking audio and translation…"
          : `Mic ${settings.speech ? "enabled" : "unavailable"} · Groq translation ${settings.translation ? "enabled" : "off"}`}
      {isWebSocketConnected &&
        settings &&
        settings.livekit !== undefined &&
        (settings.livekit ? " · LiveKit configured" : " · LiveKit off")}
    </p>
  )
}
