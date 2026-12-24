// Only shorten internal pauses. Preserve leading/trailing samples at part
// boundaries, at least 120 ms per pause and at least 92% of the clip.
export function trimPauses(samples: Float32Array, rate: number) {
  const margin = Math.ceil(rate * 0.06)
  let budget = Math.floor(samples.length * 0.08)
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
