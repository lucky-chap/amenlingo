import { useEffect, useRef, useState } from "react"

// Local only. Cancel the test if the host starts broadcasting or leaves.
export function MicCheck({
  onCheck,
}: { onCheck?: (ok: boolean) => void } = {}) {
  const active = useRef<AbortController | null>(null)
  const [result, setResult] = useState("")
  const [checking, setChecking] = useState(false)
  useEffect(() => () => active.current?.abort(), [])
  async function check() {
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    onCheck?.(false)
    setChecking(true)
    setResult(
      "Allow microphone access, then speak for three seconds. Nothing is sent."
    )
    let stream: MediaStream | undefined
    let context: AudioContext | undefined
    function stop() {
      stream?.getTracks().forEach((t) => t.stop())
      if (context && context.state !== "closed") void context.close()
    }
    signal.addEventListener("abort", stop, { once: true })
    try {
      context = new AudioContext()
      await context.resume()
      if (signal.aborted) return
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (signal.aborted) return
      const meter = context.createAnalyser()
      context.createMediaStreamSource(stream).connect(meter)
      const buffer = new Float32Array(meter.fftSize)
      let peak = 0
      for (let frame = 0; frame < 75; frame++) {
        await new Promise((resolve) => setTimeout(resolve, 40))
        if (signal.aborted) return
        meter.getFloatTimeDomainData(buffer)
        for (const n of buffer) peak = Math.max(peak, Math.abs(n))
      }
      onCheck?.(peak >= 0.01)
      setResult(
        peak < 0.01
          ? "Very low input. Check the selected microphone and gain."
          : peak >= 0.99
            ? "Input may clip. Lower the gain and test again."
            : "Microphone signal detected."
      )
    } catch {
      if (!signal.aborted)
        setResult(
          "Microphone unavailable. Check permission and the selected input."
        )
    } finally {
      stop()
      if (!signal.aborted) setChecking(false)
    }
  }
  return (
    <div>
      <button className="text-link" disabled={checking} onClick={check}>
        Test microphone locally
      </button>
      {result && (
        <p className="muted" role="status">
          {result}
        </p>
      )}
    </div>
  )
}
