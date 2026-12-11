import { welchPsd } from "./welch";

export interface SpectralMetrics {
  peakHz: number;
  bandPower: number; // sum of band-bin PSD x bin width
  rmsAmplitude: number; // sqrt(bandPower), relative units
  regularity: number; // band power within |f - peak| <= 1 Hz / band power, 0-1
  halfPowerBandwidthHz: number; // contiguous width around the peak where P >= Pmax/2
  spectralEntropy: number; // normalised by ln(nBins); 1 when total band power is 0
  jitterRms: number | null; // estimated tracking jitter within rmsAmplitude; null when it cannot be told from the peak
}

const WELCH = { nperseg: 256, noverlap: 128, nfft: 1024 };

function bandIndices(f: Float64Array, band: [number, number]): number[] {
  const idx: number[] = [];
  for (let i = 0; i < f.length; i++) if (f[i]! >= band[0] && f[i]! <= band[1]) idx.push(i);
  return idx;
}

/** Parabolic-interpolated peak frequency over band bins (inclusive); NaN if no band bins. */
export function peakInBand(f: Float64Array, p: Float64Array, band: [number, number]): number {
  const idx = bandIndices(f, band);
  if (idx.length === 0) return NaN;
  let k = idx[0]!;
  for (const i of idx) if (p[i]! > p[k]!) k = i;
  if (k === 0 || k === p.length - 1) return f[k]!;
  const a = p[k - 1]!, b = p[k]!, c = p[k + 1]!;
  const den = a - 2 * b + c;
  const delta = den === 0 ? 0 : (0.5 * (a - c)) / den;
  return f[k]! + delta * (f[1]! - f[0]!);
}

/** Fast movement is taken to be tracking jitter from here up (Hz). First value, from one photo test; adjustable. */
const JITTER_FROM_HZ = 6.5;

/**
 * Tracking jitter (RMS over the band): the typical (median) level of the fast bins, taken as flat
 * across the band. The peak +/- 1 Hz is left out so that a fast tremor is not taken for jitter; the
 * last 0.5 Hz, so that the band-pass roll-off does not lower the level.
 */
function jitterRms(f: Float64Array, p: Float64Array, band: [number, number], peakHz: number): number | null {
  const v: number[] = [];
  for (const i of bandIndices(f, [JITTER_FROM_HZ, band[1] - 0.5])) if (Math.abs(f[i]! - peakHz) > 1) v.push(p[i]!);
  if (v.length === 0) return null;
  v.sort((a, b) => a - b);
  const m = v.length >> 1;
  const level = v.length % 2 ? v[m]! : 0.5 * (v[m - 1]! + v[m]!);
  return Math.sqrt(level * (band[1] - band[0]));
}

/**
 * Takes jitter out of an RMS size. Jitter and movement are independent, so their squares add.
 * Uncertain: jitter explains at least half of the (squared) size.
 */
export function removeJitter(rms: number, jitter: number): { rms: number; uncertain: boolean } {
  return { rms: Math.sqrt(Math.max(0, rms * rms - jitter * jitter)), uncertain: rms * rms <= 2 * jitter * jitter };
}

export function spectralMetrics(
  x: Float64Array,
  fs: number,
  band: [number, number],
): SpectralMetrics | null {
  const { f, p } = welchPsd(x, fs, WELCH);
  if (f.length === 0) return null;
  const idx = bandIndices(f, band);
  if (idx.length === 0) return null;

  const peakHz = peakInBand(f, p, band);
  const df = f[1]! - f[0]!;
  let tot = 0;
  let near = 0;
  let kmax = idx[0]!;
  for (const i of idx) {
    tot += p[i]!;
    if (Math.abs(f[i]! - peakHz) <= 1) near += p[i]!;
    if (p[i]! > p[kmax]!) kmax = i;
  }
  const bandPower = tot * df;
  const regularity = tot > 0 ? near / tot : 0;

  // Half-power bandwidth: contiguous region around the max bin, within the band.
  const half = p[kmax]! / 2;
  const first = idx[0]!, last = idx[idx.length - 1]!;
  let lo = kmax;
  while (lo > first && p[lo - 1]! >= half) lo--;
  let hi = kmax;
  while (hi < last && p[hi + 1]! >= half) hi++;
  let fLo = f[lo]!;
  if (lo > first) {
    const a = p[lo - 1]!, b = p[lo]!;
    fLo = f[lo - 1]! + ((half - a) / (b - a)) * df;
  }
  let fHi = f[hi]!;
  if (hi < last) {
    const a = p[hi]!, b = p[hi + 1]!;
    fHi = f[hi]! + ((a - half) / (a - b)) * df;
  }
  const halfPowerBandwidthHz = tot > 0 ? fHi - fLo : 0;

  let spectralEntropy = 1;
  if (tot > 0) {
    const n = idx.length;
    let h = 0;
    for (const i of idx) {
      const q = p[i]! / tot;
      if (q > 0) h -= q * Math.log(q);
    }
    spectralEntropy = n < 2 ? 0 : h / Math.log(n);
  }

  return {
    peakHz,
    bandPower,
    rmsAmplitude: Math.sqrt(bandPower),
    regularity,
    halfPowerBandwidthHz,
    spectralEntropy,
    jitterRms: jitterRms(f, p, band, peakHz),
  };
}
