// The AudioContext resamples the hardware input to 16 kHz. Batch render
// quanta into 100 ms frames and transfer ownership without a second copy.
class MicrophonePCM extends AudioWorkletProcessor {
  frame = new DataView(new ArrayBuffer(3200))
  offset = 0
  process(inputs) {
    const mono = inputs[0][0]
    if (!mono) return true
    for (const sample of mono) {
      const value = Math.max(-1, Math.min(1, sample))
      this.frame.setInt16(
        this.offset,
        Math.round(value * (value < 0 ? 32768 : 32767)),
        true
      )
      this.offset += 2
      if (this.offset === this.frame.byteLength) {
        this.port.postMessage(this.frame.buffer, [this.frame.buffer])
        this.frame = new DataView(new ArrayBuffer(3200))
        this.offset = 0
      }
    }
    return true
  }
}
registerProcessor("microphone-pcm", MicrophonePCM)
