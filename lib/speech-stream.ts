import { bytesPerSecond } from "./pcm"

// 60 complete MPEG-2 Layer III frames at 24 kHz, 48 kbps (1.44 s).
// Always retain the original stream for late joiners and decoder fallback.
export const introBytes = 60 * 144

export async function streamMp3(
  stream: ReadableStream<Uint8Array>,
  publish?: (intro: ArrayBuffer) => Promise<boolean>
) {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  let offered = false
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > 4 * 1024 * 1024) throw new Error()
      chunks.push(value)
      if (publish && !offered && size > introBytes) {
        offered = true
        const intro = new Uint8Array(introBytes)
        let offset = 0
        for (const chunk of chunks) {
          const part = chunk.subarray(0, introBytes - offset)
          intro.set(part, offset)
          offset += part.length
        }
        // If the encoder uses a different frame layout, play the whole file.
        let aligned = true
        for (let i = 0; i < introBytes; i += 144) {
          if (
            intro[i] !== 0xff ||
            (intro[i + 1] & 0xfe) !== 0xf2 ||
            (intro[i + 2] & 0xfe) !== 0x64
          ) {
            aligned = false
            break
          }
        }
        if (aligned && !(await publish(intro.buffer))) throw new Error()
      }
    }
    const audio = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) {
      audio.set(chunk, offset)
      offset += chunk.length
    }
    if (size < 4 || audio[0] !== 0xff || (audio[1] & 0xe0) !== 0xe0)
      throw new Error()
    return audio.buffer
  } finally {
    await reader.cancel().catch(() => {})
  }
}

// Network reads can split samples. Keep a short tail so EOF always produces
// a final playable file, even when the response ends on a part boundary.
export async function streamPcm(
  stream: ReadableStream<Uint8Array>,
  publish: (pcm: ArrayBuffer, index: number) => Promise<boolean>
) {
  const reader = stream.getReader()
  const tail = bytesPerSecond / 10
  const buffer = new Uint8Array(3 * bytesPerSecond + tail)
  let target = bytesPerSecond
  let used = 0
  let total = 0
  let index = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > 4 * 1024 * 1024) throw new Error()
      for (let start = 0; start < value.length;) {
        const count = Math.min(value.length - start, target + tail - used)
        buffer.set(value.subarray(start, start + count), used)
        start += count
        used += count
        if (used === target + tail) {
          if (!(await publish(buffer.buffer.slice(0, target), index++)))
            throw new Error()
          buffer.copyWithin(0, target, used)
          used = tail
          target = 3 * bytesPerSecond
        }
      }
    }
    if (!used || used % 2) throw new Error()
    return buffer.buffer.slice(0, used)
  } finally {
    await reader.cancel().catch(() => {})
  }
}
