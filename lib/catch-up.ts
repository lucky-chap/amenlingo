// Only shorten internal pauses. Preserve leading/trailing samples at part
// boundaries, at least 120 ms per pause and at least 92% of the clip.
export function trimPauses(
  samples: Float32Array,
  rate: number,
  limit = samples.length
) {
  const margin = Math.ceil(rate * 0.06)
  let budget = Math.min(limit, Math.floor(samples.length * 0.08))
  const result = new Float32Array(samples.length)
  let written = 0
  for (let i = 0; i < samples.length;) {
    if (!(Math.abs(samples[i]) < 0.001)) {
      result[written++] = samples[i++]
      continue
    }
    const start = i
    while (i < samples.length && Math.abs(samples[i]) < 0.001) i++
    const cut =
      start && i < samples.length
        ? Math.min(budget, Math.max(0, i - start - 2 * margin))
        : 0
    budget -= cut
    const keep = cut ? margin : 0
    result.set(samples.subarray(start, start + keep), written)
    result.set(samples.subarray(start + keep + cut, i), written + keep)
    written += i - start - cut
    while (i < samples.length && Math.abs(samples[i]) >= 0.001)
      result[written++] = samples[i++]
  }
  return result.subarray(0, written)
}

export type ListeningMode = "everything" | "live"

export function catchUpRate(mode: ListeningMode, backlogMs: number) {
  if (backlogMs <= 6000) return 1
  if (mode === "live") return backlogMs >= 15000 ? 1.15 : 1.1
  return backlogMs >= 15000 ? 1.1 : 1.05
}

// Waveform similarity overlap-add (WSOLA). Keep the original sample rate
// and join short, aligned sections of speech with a linear crossfade.
export function compressSpeech(
  input: Float32Array,
  rate: number,
  speed: number
) {
  if (speed <= 1 || input.length < rate * 0.12) return input
  const target = Math.ceil(input.length / speed)
  const samples = trimPauses(input, rate, input.length - target)
  if (samples.length === target) return samples
  const hop = Math.round(rate * 0.032)
  const overlap = Math.round(rate * 0.012)
  const search = Math.round(rate * 0.006)
  const stride = Math.max(1, Math.round(rate / 8000))
  const output = new Float32Array(target)
  output.set(samples.subarray(0, hop + overlap))
  const cut = samples.length - target
  // Spread compression across the interior. Copy both ends unchanged so
  // streamed parts and the MP3 preview can still meet sample for sample.
  let previous = 0
  for (let pos = hop; pos + overlap < target; pos += hop) {
    const length = Math.min(hop + overlap, target - pos)
    const last = pos + length === target
    const ideal = Math.round((cut * pos) / (target - hop))
    const low = last ? cut : Math.max(previous, ideal - search)
    const high = last ? cut : Math.min(cut, ideal + search)
    let best = low
    let error = Infinity
    // Compare at roughly 8 kHz, then refine at full sample precision.
    function compare(offset: number) {
      let score = 0
      for (let i = 0; i < overlap; i += stride) {
        const diff = output[pos + i] - samples[pos + offset + i]
        score += diff * diff
        if (score >= error) return
      }
      error = score
      best = offset
    }
    for (let offset = low; offset <= high; offset += stride) compare(offset)
    const coarse = best
    for (
      let offset = Math.max(low, coarse - stride + 1);
      offset <= Math.min(high, coarse + stride - 1);
      offset++
    )
      compare(offset)
    for (let i = 0; i < overlap; i++) {
      const mix = i / overlap
      output[pos + i] += mix * (samples[pos + best + i] - output[pos + i])
    }
    output.set(
      samples.subarray(pos + best + overlap, pos + best + length),
      pos + overlap
    )
    previous = best
    if (last) break
  }
  return output
}
