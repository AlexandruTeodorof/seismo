// Photo calibration: a still photo of a hand shows how much the tracker shakes by itself (jitter).
// Pure: no DOM.
import { ALGORITHM_VERSION, FINGERS, type Finger } from "../dsp/types";
import type { SignalMetrics } from "../dsp/analyze";
import type { analyzeSession } from "./analyzeSession";
import { handSizeFrac } from "./hands";
import type { Session } from "./session";
import type { HandLabel } from "./types";

/** Limits, as fractions of hand size. First values from one real photo test; adjustable. */
export const CALIBRATION = {
  maxWander: 0.01, // how far a photo's wrist may wander (RMS); a hand held still wanders 1.5% or more
  maxJitter: 0.005, // larger than this is movement, not jitter
  sizeTolerance: 0.25, // hand size in a recording compared with the photo
} as const;

export type SignalName = "wrist" | Finger;
export const SIGNAL_NAMES: readonly SignalName[] = ["wrist", ...FINGERS];

/** RMS jitter in the tremor band and in the slow band, relative to hand size. */
export interface Jitter {
  tremor: number;
  slow: number;
}

export interface Calibration {
  createdAt: string; // ISO, of the photo recording
  algorithmVersion: string;
  handSize: number; // median, fraction of the image height
  jitter: Record<SignalName, Jitter>;
}

export type CalibrationError = "bad_recording" | "two_hands" | "moved";

type Analysis = ReturnType<typeof analyzeSession>;

function median(v: number[]): number {
  return [...v].sort((a, b) => a - b)[v.length >> 1]!;
}

const sd = (v: number[]) => {
  const m = v.reduce((a, x) => a + x, 0) / v.length;
  return Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length);
};

/** The landmarks of one hand, frame by frame. */
function handXy(s: Session, hand: HandLabel): Float32Array[] {
  return s.frames.flatMap((f) => f.hands.filter((h) => h.label === hand).map((h) => h.xy));
}

const aspectOf = (s: Session) => s.meta.imageWidth / s.meta.imageHeight;

function medianHandSize(s: Session, hand: HandLabel): number | null {
  const all = handXy(s, hand);
  return all.length > 0 ? median(all.map((xy) => handSizeFrac(xy, aspectOf(s)))) : null;
}

/** Jitter from a photo recording, or why it cannot be used. A real hand must be refused: it would erase real tremor. */
export function calibrate(s: Session, a: Analysis): Calibration | CalibrationError {
  // A hand seen only briefly has no metrics: usually the label flickering, not a second hand.
  const measured = (h: HandLabel) => {
    const r = a[h];
    return r && !("reason" in r) ? r : null;
  };
  if (measured("left") && measured("right")) return "two_hands";
  const hand: HandLabel = measured("left") ? "left" : "right";
  const m = measured(hand);
  const size = medianHandSize(s, hand);
  if (!m || !size) return "bad_recording";

  const jitter = {} as Calibration["jitter"];
  for (const name of SIGNAL_NAMES) {
    const sig: SignalMetrics | null = name === "wrist" ? m.wrist : m.fingers[name].tip;
    if (!sig) return "bad_recording";
    if (sig.rmsAmplitude > CALIBRATION.maxJitter) return "moved";
    jitter[name] = { tremor: sig.rmsAmplitude, slow: sig.slowRms };
  }
  const xy = handXy(s, hand);
  const wander = Math.hypot(sd(xy.map((p) => p[0]! * aspectOf(s))), sd(xy.map((p) => p[1]!))) / size;
  if (wander > CALIBRATION.maxWander) return "moved";
  return { createdAt: s.meta.createdAt, algorithmVersion: m.algorithmVersion, handSize: size, jitter };
}

/**
 * Removes jitter from a size. Jitter and movement are independent, so their squares add.
 * Uncertain: jitter explains at least half of the (squared) result.
 */
export function correctSize(rms: number, jitter: number): { size: number; uncertain: boolean } {
  return { size: Math.sqrt(Math.max(0, rms * rms - jitter * jitter)), uncertain: rms * rms < 2 * jitter * jitter };
}

/** Hand size in this recording divided by the photo's; null when the hand is not in it. */
export function sizeRatio(s: Session, hand: HandLabel, c: Calibration): number | null {
  const size = medianHandSize(s, hand);
  return size === null ? null : size / c.handSize;
}

/** A stored calibration, or null if there is none, it is damaged, or the metrics have changed since. */
export function loadCalibration(text: string | null): Calibration | null {
  try {
    const c = JSON.parse(text ?? "null") as Calibration | null;
    const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0;
    const ok =
      c !== null &&
      typeof c.createdAt === "string" &&
      c.algorithmVersion === ALGORITHM_VERSION &&
      num(c.handSize) &&
      c.handSize > 0 &&
      SIGNAL_NAMES.every((n) => num(c.jitter[n].tremor) && num(c.jitter[n].slow));
    return ok ? c : null;
  } catch {
    return null;
  }
}
