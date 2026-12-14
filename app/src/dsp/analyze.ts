import { alongTremorAxis, type XY } from "./axis";
import { butterBandpass, butterLowpass, tremorBand } from "./butter";
import { coherenceAt } from "./coherence";
import { sosFiltfilt } from "./filtfilt";
import { detectJerks } from "./jerks";
import { handSignals, isDetected, type LandmarkFrame } from "./landmarks";
import { CLEAR_GAP, cleanTimestamps, estimateSourceFps, medianInterval, resampleUniform } from "./resample";
import { spectralMetrics, type SpectralMetrics } from "./spectral";
import { tremorStabilityIndex } from "./tsi";
import { ALGORITHM_VERSION, ANALYSIS_FS, FINGERS, type Finger, type UniformSignal } from "./types";
import { frequencyVariability } from "./variability";

export interface SignalMetrics extends SpectralMetrics {
  band: [number, number];
  variability: { sdHz: number; cv: number } | null;
  tsi: number | null;
  jerksPerMin: number;
  slowRms: number; // RMS of SLOW_BAND: slow tremor or drift, not told apart
}
export interface FlexionMetrics {
  meanDeg: number;
  driftDegPerMin: number;
  tremor: SignalMetrics | null;
}
export type Insufficient = {
  reason: "too_short" | "invalid_missing" | "no_hand" | "bad_timestamps" | "low_fps";
};
export interface HandMetrics {
  algorithmVersion: string;
  sourceFps: number; // effective rate of detected frames: (nDetected − 1) / their time span
  missingFraction: number; // 1 − nDetected / expected frames (expected = frames plus those missing inside clear gaps)
  /** Always true: any invalid step returns Insufficient instead. Kept for interface stability. */
  valid: boolean;
  fingers: Record<Finger, { tip: SignalMetrics | null; flexion: FlexionMetrics }>;
  wrist: SignalMetrics | null;
  coherence: { pair: [Finger, Finger]; value: number | null }[]; // all pairs among index, middle, ring, little at the middle finger's peak
}

const MAX_MISSING = 0.1;
const MIN_EFFECTIVE_FPS = 20;
// Timestamp sanity (seconds): frame rate within [1, 240] fps and at most 10 min of recording.
const MIN_FRAME_FPS = 1;
const MAX_FRAME_FPS = 240;
const MAX_SPAN_S = 600;
const SLOW_BAND: [number, number] = [0.5, 2]; // Hz, just below the tremor band
const MIN_SAMPLES = 256; // one 4 s Welch window at ANALYSIS_FS
const fs = ANALYSIS_FS;

type Resampled = UniformSignal & { sourceFps: number };

function uniform(t: Float64Array, x: Float64Array): Resampled {
  const c = cleanTimestamps(t, x);
  return resampleUniform(c.t, c.x, fs);
}

/** x and y on the same grid, then the movement along the tremor's direction (as one signal). */
function uniformAlongAxis(t: Float64Array, p: XY, sourceFps: number): Resampled {
  const rx = uniform(t, p.x), ry = uniform(t, p.y);
  const band = tremorBand(sourceFps);
  if (rx.x.length < MIN_SAMPLES || !(band[1] > band[0])) return rx; // too short to measure: signalMetrics returns null
  return { ...rx, x: alongTremorAxis({ x: rx.x, y: ry.x }, band, fs) };
}

function rms(x: Float64Array): number {
  let s = 0;
  for (const v of x) s += v * v;
  return Math.sqrt(s / x.length);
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
      slowRms: rms(sosFiltfilt(butterBandpass(4, SLOW_BAND[0], SLOW_BAND[1], fs), r.x)),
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

/** Frame times with non-finite and non-increasing entries dropped. */
function cleanTimes(tS: number[]): Float64Array {
  const t = Float64Array.from(tS);
  return cleanTimestamps(t, new Float64Array(t.length)).t;
}

export function analyzeHand(frames: LandmarkFrame[]): HandMetrics | Insufficient {
  const detT = cleanTimes(frames.filter(isDetected).map((f) => f.tS));
  const nDetected = detT.length;
  if (nDetected === 0) return { reason: "no_hand" };

  // Checked before any resampling so absurd timestamps never allocate huge grids.
  const allT = cleanTimes(frames.map((f) => f.tS));
  if (allT.length < 2) return { reason: "too_short" };
  const frameFps = estimateSourceFps(allT); // null frames included
  const spanS = allT[allT.length - 1]! - allT[0]!;
  if (!(frameFps >= MIN_FRAME_FPS && frameFps <= MAX_FRAME_FPS && spanS <= MAX_SPAN_S)) {
    return { reason: "bad_timestamps" };
  }

  // Only clear gaps (> CLEAR_GAP x median interval) count as frames that never arrived; steady
  // skipping is judged by the effective-fps rule below.
  const med = medianInterval(allT);
  let expected = allT.length;
  for (let i = 1; i < allT.length; i++) {
    const dt = allT[i]! - allT[i - 1]!;
    if (dt > CLEAR_GAP * med) expected += Math.round(dt / med) - 1;
  }
  const missingFraction = 1 - nDetected / expected;
  if (missingFraction > MAX_MISSING) return { reason: "invalid_missing" };

  const detSpanS = nDetected > 1 ? detT[nDetected - 1]! - detT[0]! : 0;
  const sourceFps = detSpanS > 0 ? (nDetected - 1) / detSpanS : 0;
  if (sourceFps < MIN_EFFECTIVE_FPS) return { reason: "low_fps" };

  const sig = handSignals(frames);
  if (sig === null) return { reason: "too_short" };

  // Every signal shares sig.t, so all resample onto the same grid.
  const wristR = uniformAlongAxis(sig.t, sig.wrist, sourceFps);
  if (wristR.x.length < MIN_SAMPLES) return { reason: "too_short" };

  const fingers = {} as HandMetrics["fingers"];
  const filteredTips = {} as Record<Finger, Float64Array | null>;
  for (const f of FINGERS) {
    const tip = signalMetrics(uniformAlongAxis(sig.t, sig.fingers[f].tip, sourceFps), sourceFps);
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
