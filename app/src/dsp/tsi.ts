/**
 * Tremor stability index (di Biase et al., Brain 2017;140:1977-1986): upward zero crossings,
 * f_n = 1/T_n between successive crossings, TSI = IQR of the cycle-to-cycle change in f_n.
 * Checked against the paper's methods (PMC5493195). Differences: the paper first band-passes
 * around the individual peak (fc ± 2 Hz, 3rd-order zero-phase); here the caller supplies an
 * already band-passed signal. The paper specifies no minimum cycle count; 10 is our choice.
 */
export function tremorStabilityIndex(xBandpassed: Float64Array, fs: number): number | null {
  const x = xBandpassed;
  const cross: number[] = [];
  for (let i = 0; i + 1 < x.length; i++) {
    if (x[i]! < 0 && x[i + 1]! >= 0) cross.push((i + (0 - x[i]!) / (x[i + 1]! - x[i]!)) / fs);
  }
  // n crossings give n-1 cycles.
  if (cross.length - 1 < 10) return null;
  const freq: number[] = [];
  for (let i = 0; i + 1 < cross.length; i++) freq.push(1 / (cross[i + 1]! - cross[i]!));
  const d: number[] = [];
  for (let i = 0; i + 1 < freq.length; i++) d.push(freq[i + 1]! - freq[i]!);
  d.sort((a, b) => a - b);
  return quantile(d, 0.75) - quantile(d, 0.25);
}

function quantile(sorted: number[], q: number): number {
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}
