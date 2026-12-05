import { butterBandpass, butterLowpass, tremorBand } from "./butter";
import { coherenceAt } from "./coherence";
import { sosFiltfilt } from "./filtfilt";
import { detectJerks } from "./jerks";
import { handSignals, isDetected, type LandmarkFrame } from "./landmarks";
import { cleanTimestamps, resampleUniform } from "./resample";
import { spectralMetrics, type SpectralMetrics } from "./spectral";
import { tremorStabilityIndex } from "./tsi";
import { ALGORITHM_VERSION, ANALYSIS_FS, FINGERS, type Finger, type UniformSignal } from "./types";
import { frequencyVariability } from "./variability";

export interface SignalMetrics extends SpectralMetrics {
  band: [number, number];
  variability: { sdHz: number; cv: number } | null;
  tsi: number | null;
  jerksPerMin: number;
}
export interface FlexionMetrics {
  meanDeg: number;
  driftDegPerMin: number;
  tremor: SignalMetrics | null;
}
export type Insufficient = { reason: "too_short" | "invalid_missing" | "no_hand" };
export interface HandMetrics {
  algorithmVersion: string;
  sourceFps: number;
  missingFraction: number;
  valid: boolean;
  fingers: Record<Finger, { tip: SignalMetrics | null; flexion: FlexionMetrics }>;
  wrist: SignalMetrics | null;
  coherence: { pair: [Finger, Finger]; value: number | null }[]; // all pairs among index, middle, ring, little at the middle finger's peak
}

const MAX_MISSING = 0.1;
const MIN_SAMPLES = 256; // one 4 s Welch window at ANALYSIS_FS
const fs = ANALYSIS_FS;

type Resampled = UniformSignal & { sourceFps: number };

function uniform(t: Float64Array, x: Float64Array): Resampled {
  const c = cleanTimestamps(t, x);
  return resampleUniform(c.t, c.x, fs);
}

/** Tremor-band metrics of one resampled signal; `filtered` is the band-passed signal (for coherence). */
function signalMetrics(r: Resampled, sourceFps: number): { m: SignalMetrics; filtered: Float64Array } | null {
  const band = tremorBand(sourceFps);
  if (r.x.length < MIN_SAMPLES || !(band[1] > band[0])) return null;
  const filtered = sosFiltfilt(butterBandpass(4, band[0], band[1], fs), r.x);
  const spec = spectralMetrics(filtered, fs, band);
  if (spec === null) return null;
  const v = frequencyVariability(filtered, fs, band);
  // R9 (di Biase 2017): TSI on the resampled signal band-passed around the measured peak (order 3, zero-phase).
  const lo = Math.max(0.5, spec.peakHz - 2);
  const hi = Math.min(spec.peakHz + 2, 0.45 * sourceFps, fs / 2 - 0.5);
  const tsi = lo < hi ? tremorStabilityIndex(sosFiltfilt(butterBandpass(3, lo, hi, fs), r.x), fs) : null;
  return {
    m: {
      ...spec,
      band,
      variability: v && { sdHz: v.sdHz, cv: v.cv },
      tsi,
      jerksPerMin: detectJerks(r, sourceFps).perMinute,
    },
    filtered,
  };
}

/** Mean and least-squares slope (deg/min) of the 1 Hz low-passed angle, over valid samples only. */
function flexionTrend(r: Resampled): { meanDeg: number; driftDegPerMin: number } {
  const y = sosFiltfilt(butterLowpass(4, 1, fs), r.x);
  let n = 0, st = 0, sy = 0;
  for (let i = 0; i < y.length; i++) {
    if (!r.valid[i]) continue;
    n++;
    st += i / fs;
    sy += y[i]!;
  }
  const mt = st / n, my = sy / n;
  let num = 0, den = 0;
  for (let i = 0; i < y.length; i++) {
    if (!r.valid[i]) continue;
    const dt = i / fs - mt;
    num += dt * (y[i]! - my);
    den += dt * dt;
  }
  return { meanDeg: my, driftDegPerMin: den > 0 ? (num / den) * 60 : 0 };
}

const COHERENCE_FINGERS: Finger[] = ["index", "middle", "ring", "little"];

export function analyzeHand(frames: LandmarkFrame[]): HandMetrics | Insufficient {
  const nDetected = frames.filter(isDetected).length;
  if (nDetected === 0) return { reason: "no_hand" };
  const missingFraction = 1 - nDetected / frames.length;
  if (missingFraction > MAX_MISSING) return { reason: "invalid_missing" };
  const sig = handSignals(frames);
  if (sig === null) return { reason: "too_short" };

  // Every signal shares sig.t, so all resample onto the same grid.
  const wristR = uniform(sig.t, sig.wrist);
  if (wristR.x.length < MIN_SAMPLES) return { reason: "too_short" };
  const sourceFps = wristR.sourceFps;

  const fingers = {} as HandMetrics["fingers"];
  const filteredTips = {} as Record<Finger, Float64Array | null>;
  for (const f of FINGERS) {
    const tip = signalMetrics(uniform(sig.t, sig.fingers[f].tip), sourceFps);
    filteredTips[f] = tip?.filtered ?? null;
    const angle = uniform(sig.t, sig.fingers[f].flexionDeg);
    fingers[f] = {
      tip: tip?.m ?? null,
      flexion: { ...flexionTrend(angle), tremor: signalMetrics(angle, sourceFps)?.m ?? null },
    };
  }

  const refHz = fingers.middle.tip?.peakHz ?? null;
  const coherence: HandMetrics["coherence"] = [];
  for (let i = 0; i < COHERENCE_FINGERS.length; i++) {
    for (let j = i + 1; j < COHERENCE_FINGERS.length; j++) {
      const a = COHERENCE_FINGERS[i]!, b = COHERENCE_FINGERS[j]!;
      const xa = filteredTips[a], xb = filteredTips[b];
      const value = refHz !== null && xa && xb ? coherenceAt(xa, xb, fs, refHz) : null;
      coherence.push({ pair: [a, b], value });
    }
  }

  return {
    algorithmVersion: ALGORITHM_VERSION,
    sourceFps,
    missingFraction,
    valid: true,
    fingers,
    wrist: signalMetrics(wristR, sourceFps)?.m ?? null,
    coherence,
  };
}
