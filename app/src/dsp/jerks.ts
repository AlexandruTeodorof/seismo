import { butterLowpass } from "./butter";
import { sosFiltfilt } from "./filtfilt";
import type { UniformSignal } from "./types";

export interface JerkEvent {
  tS: number;
  durationMs: number;
  peakVelocity: number;
}

const FILTER_ORDER = 4;
const PADLEN = 3 * (2 * (FILTER_ORDER / 2) + 1);
const MAX_JERK_MS = 150;

function median(v: number[]): number {
  if (v.length === 0) return 0;
  const s = Float64Array.from(v).sort();
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : 0.5 * (s[m - 1]! + s[m]!);
}

/** Linear interpolation across invalid samples (edges hold the nearest valid value). */
function fillInvalid(sig: UniformSignal): Float64Array {
  const { x, valid } = sig;
  const y = Float64Array.from(x);
  let prev = -1;
  for (let i = 0; i < y.length; i++) {
    if (!valid[i]) continue;
    if (prev < 0) {
      for (let k = 0; k < i; k++) y[k] = x[i]!;
    } else if (i - prev > 1) {
      for (let k = prev + 1; k < i; k++) {
        y[k] = x[prev]! + ((x[i]! - x[prev]!) * (k - prev)) / (i - prev);
      }
    }
    prev = i;
  }
  if (prev >= 0) for (let k = prev + 1; k < y.length; k++) y[k] = x[prev]!;
  return y;
}

/** Detect short, sharp jerks: |velocity| above median + 5 × raw MAD, lasting < 150 ms
 * and bounded on both sides by valid sub-threshold samples. */
export function detectJerks(
  sig: UniformSignal,
  sourceFps: number,
): { events: JerkEvent[]; perMinute: number } {
  const { fs, valid } = sig;
  const n = sig.x.length;
  let nValid = 0;
  for (let i = 0; i < n; i++) if (valid[i]) nValid++;
  if (n <= PADLEN || nValid === 0) return { events: [], perMinute: 0 };

  const cutoff = Math.min(20, 0.45 * sourceFps);
  const y = sosFiltfilt(butterLowpass(FILTER_ORDER, cutoff, fs), fillInvalid(sig));

  // Central-difference speed; defined only where the sample and both neighbours are valid.
  const speed = new Float64Array(n);
  const ok = new Uint8Array(n);
  const vals: number[] = [];
  for (let i = 1; i < n - 1; i++) {
    if (valid[i] && valid[i - 1] && valid[i + 1]) {
      speed[i] = (Math.abs(y[i + 1]! - y[i - 1]!) * fs) / 2;
      ok[i] = 1;
      vals.push(speed[i]!);
    }
  }
  const med = median(vals);
  const mad = median(vals.map((v) => Math.abs(v - med)));
  const threshold = med + 5 * mad;

  const events: JerkEvent[] = [];
  let i = 1;
  while (i < n - 1) {
    if (!ok[i] || speed[i]! <= threshold) {
      i++;
      continue;
    }
    let j = i;
    let peak = i;
    while (j + 1 < n - 1 && ok[j + 1] && speed[j + 1]! > threshold) {
      j++;
      if (speed[j]! > speed[peak]!) peak = j;
    }
    const durationMs = ((j - i + 1) / fs) * 1000;
    // A run must end at the threshold on both sides; one bounded by a gap has an unknown duration.
    const gapBounded = !ok[i - 1] || !ok[j + 1];
    if (durationMs < MAX_JERK_MS && !gapBounded) {
      events.push({ tS: peak / fs, durationMs, peakVelocity: speed[peak]! });
    }
    i = j + 1;
  }

  const minutes = nValid / fs / 60;
  return { events, perMinute: events.length / minutes };
}
