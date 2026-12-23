// Both the worklet and streaming socket use mono 16 kHz signed PCM16-LE.
export const bytesPerSecond = 32000

export function wav(pcm: ArrayBuffer) {
  const header = new DataView(new ArrayBuffer(44))
  function tag(offset: number, value: string) {
    for (let i = 0; i < value.length; i++)
      header.setUint8(offset + i, value.charCodeAt(i))
  }
  tag(0, "RIFF")
  header.setUint32(4, pcm.byteLength + 36, true)
  tag(8, "WAVEfmt ")
  header.setUint32(16, 16, true)
  header.setUint16(20, 1, true)
  header.setUint16(22, 1, true)
  header.setUint32(24, 16000, true)
  header.setUint32(28, bytesPerSecond, true)
  header.setUint16(32, 2, true)
  header.setUint16(34, 16, true)
  tag(36, "data")
  header.setUint32(40, pcm.byteLength, true)
  return new Blob([header.buffer, pcm], { type: "audio/wav" })
}
