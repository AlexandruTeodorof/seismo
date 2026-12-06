// Live tracking-quality assessment and rate meters. Pure: no DOM calls.

export const QUALITY = {
  windowS: 2,
  staleS: 1, // newest frame older than this: "no_frames"
  warnFps: 25,
  minFps: 20,
  maxMissing: 0.1,
  minHandFrac: 0.08,
  minLuma: 70,
} as const; // advisory, adjustable

export type QualityIssue = "no_frames" | "no_hand" | "low_fps" | "very_low_fps" | "missing" | "hand_small" | "dark";

export interface QualitySample {
  tS: number;
  detected: boolean;
  handFrac: number | null;
}

export interface Quality {
  level: "good" | "warn" | "bad";
  issues: QualityIssue[];
  effectiveFps: number;
  detectedFraction: number;
  handFrac: number | null;
  luma: number | null;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/**
 * Quality over the QUALITY.windowS seconds before nowS (same time base as the samples' tS).
 * With no sample in the last QUALITY.staleS seconds, frames have stopped: bad with "no_frames"
 * rather than the last good values.
 */
export function assessQuality(samples: QualitySample[], luma: number | null, nowS: number): Quality {
  let latest = -Infinity;
  for (const s of samples) if (s.tS > latest) latest = s.tS;
  if (!(nowS - latest <= QUALITY.staleS)) {
    return { level: "bad", issues: ["no_frames"], effectiveFps: 0, detectedFraction: 0, handFrac: null, luma };
  }
  const win = samples.filter((s) => s.tS >= nowS - QUALITY.windowS && s.tS <= nowS);
  const det = win.filter((s) => s.detected);

  const detectedFraction = win.length > 0 ? det.length / win.length : 0;
  let effectiveFps = 0;
  if (det.length >= 2) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of det) {
      if (s.tS < lo) lo = s.tS;
      if (s.tS > hi) hi = s.tS;
    }
    const span = hi - lo;
    effectiveFps = span > 0 ? (det.length - 1) / span : 0;
  }
  const fracs = det.map((s) => s.handFrac).filter((f): f is number => f !== null);
  const handFrac = fracs.length > 0 ? median(fracs) : null;

  const issues: QualityIssue[] = [];
  if (det.length === 0) issues.push("no_hand");
  if (det.length >= 2) {
    if (effectiveFps < QUALITY.minFps) issues.push("very_low_fps");
    else if (effectiveFps < QUALITY.warnFps) issues.push("low_fps");
  }
  if (det.length >= 1 && detectedFraction < 1 - QUALITY.maxMissing) issues.push("missing");
  if (handFrac !== null && handFrac < QUALITY.minHandFrac) issues.push("hand_small");
  if (luma !== null && luma < QUALITY.minLuma) issues.push("dark");

  const bad = issues.some((i) => i === "no_hand" || i === "very_low_fps" || i === "missing");
  const level = bad ? "bad" : issues.length > 0 ? "warn" : "good";
  return { level, issues, effectiveFps, detectedFraction, handFrac, luma };
}

/** Mean of 0.299R + 0.587G + 0.114B over RGBA pixels, 0-255. */
export function meanLuma(rgba: Uint8ClampedArray): number {
  const n = Math.floor(rgba.length / 4);
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    sum += 0.299 * rgba[o]! + 0.587 * rgba[o + 1]! + 0.114 * rgba[o + 2]!;
  }
  return sum / n;
}

/**
 * Events per second over the 2 s before nowS: (ticks - 1) / span of those ticks; 0 with fewer than 2.
 * nowS uses the ticks' time base, so the rate decays to 0 when ticks stop.
 */
export class RateMeter {
  private ticks: number[] = [];

  tick(tS: number): void {
    this.ticks.push(tS);
    this.evict(tS);
  }

  private evict(nowS: number): void {
    const cutoff = nowS - 2;
    let drop = 0;
    while (drop < this.ticks.length && this.ticks[drop]! < cutoff) drop++;
    if (drop > 0) this.ticks.splice(0, drop);
  }

  rate(nowS: number): number {
    this.evict(nowS);
    const n = this.ticks.length;
    if (n < 2) return 0;
    const span = this.ticks[n - 1]! - this.ticks[0]!;
    return span > 0 ? (n - 1) / span : 0;
  }
}

/**
 * Frames per second from a running frame counter (e.g. rVFC presentedFrames) over the 2 s before nowS:
 * Δcount / Δtime. Counts frames the source presented even when callbacks were skipped,
 * so it measures the camera independently of inference. Restarts if the counter goes back.
 */
export class FrameCountMeter {
  private samples: { tS: number; count: number }[] = [];

  tick(tS: number, count: number): void {
    const last = this.samples[this.samples.length - 1];
    if (last && count < last.count) this.samples = [];
    this.samples.push({ tS, count });
    this.evict(tS);
  }

  private evict(nowS: number): void {
    const cutoff = nowS - 2;
    let drop = 0;
    while (drop < this.samples.length && this.samples[drop]!.tS < cutoff) drop++;
    if (drop > 0) this.samples.splice(0, drop);
  }

  /** nowS uses the ticks' time base, so the rate decays to 0 when ticks stop. */
  rate(nowS: number): number {
    this.evict(nowS);
    const n = this.samples.length;
    if (n < 2) return 0;
    const a = this.samples[0]!;
    const b = this.samples[n - 1]!;
    const span = b.tS - a.tS;
    return span > 0 ? (b.count - a.count) / span : 0;
  }
}
