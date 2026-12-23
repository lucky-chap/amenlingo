type Issue =
  | "TypeError"
  | "RangeError"
  | "Error"
  | "Microphone"
  | "Upload"
  | "Playback"
  | "Caption"
  | "AudioUnavailable"

export function report(kind: Issue) {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN
  if (!dsn) return
  const segment = location.pathname.split("/")[1]
  const screen = ["host", "listen", "demo"].includes(segment) ? segment : "home"
  void import("@sentry/browser")
    .then((sentry) => {
      if (!sentry.getClient()) {
        sentry.init({
          dsn,
          defaultIntegrations: false,
          sendClientReports: false,
          dataCollection: { userInfo: false },
          beforeSend: (event) => ({
            type: event.type,
            event_id: event.event_id,
            timestamp: event.timestamp,
            level: "error",
            message: "SermonBridge issue",
            tags: { screen: event.tags?.screen, kind: event.tags?.kind },
          }),
        })
      }
      sentry.captureEvent({
        message: "SermonBridge issue",
        level: "error",
        tags: { screen, kind },
      })
    })
    .catch(() => {})
}
