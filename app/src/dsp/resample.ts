import { ANALYSIS_FS, type UniformSignal } from "./types";

/** Drops non-finite samples and any sample whose time is <= the previous kept time. */
export function cleanTimestamps(
  t: Float64Array,
  x: Float64Array,
): { t: Float64Array; x: Float64Array } {
  const ot: number[] = [];
  const ox: number[] = [];
  let last = -Infinity;
  for (let i = 0; i < t.length; i++) {
    if (!Number.isFinite(t[i]!) || !Number.isFinite(x[i]!) || t[i]! <= last) continue;
    ot.push(t[i]!);
    ox.push(x[i]!);
    last = t[i]!;
  }
  return { t: Float64Array.from(ot), x: Float64Array.from(ox) };
}

/** A source interval longer than this many median intervals is a clear gap (steady frame skipping stays below it). */
export const CLEAR_GAP = 2.5;

/** Median gap between consecutive timestamps. */
export function medianInterval(t: Float64Array): number {
  if (t.length < 2) return NaN;
  const d = new Float64Array(t.length - 1);
  for (let i = 0; i < d.length; i++) d[i] = t[i + 1]! - t[i]!;
  d.sort();
  const m = d.length >> 1;
  return d.length % 2 ? d[m]! : 0.5 * (d[m - 1]! + d[m]!);
}

/** 1 / median interval. */
export function estimateSourceFps(t: Float64Array): number {
  return 1 / medianInterval(t);
}

/**
 * Linear resample onto a uniform grid from t[0]! to t[last]!. Grid points strictly inside a
 * source interval longer than 2.5 x the median interval are flagged invalid.
 */
export function resampleUniform(
  t: Float64Array,
  x: Float64Array,
  fs: number = ANALYSIS_FS,
): UniformSignal & { missingFraction: number; sourceFps: number } {
  if (t.length < 2) {
    return { fs, x: new Float64Array(0), valid: new Uint8Array(0), missingFraction: 0, sourceFps: NaN };
  }
  const med = medianInterval(t);
  const t0 = t[0]!;
  const n = Math.floor((t[t.length - 1]! - t0) * fs + 1e-9) + 1;
  const out = new Float64Array(n);
  const valid = new Uint8Array(n);
  let j = 0;
  let missing = 0;
  for (let i = 0; i < n; i++) {
    const g = t0 + i / fs;
    while (j < t.length - 2 && t[j + 1]! <= g) j++;
    const span = t[j + 1]! - t[j]!;
    const a = (g - t[j]!) / span;
    out[i] = x[j]! + (x[j + 1]! - x[j]!) * Math.min(1, Math.max(0, a));
    const inside = g > t[j]! && g < t[j + 1]!;
    if (inside && span > CLEAR_GAP * med) missing++;
    else valid[i] = 1;
  }
  return { fs, x: out, valid, missingFraction: missing / n, sourceFps: 1 / med };
}
