// Test helper: scans, steps and results for the history and trend models.
import type { HandResult } from "../capture/analyzeSession";
import type { Pose, StepHand } from "../capture/poses";
import type { HandMetrics } from "../dsp/analyze";
import { FINGERS } from "../dsp/types";
import type { StepWithResult } from "../store/types";
import type { HistoryScan } from "../app/historyModel";

// A camera so fast that resampling loses nothing (gain 1), so the sizes below are the plain ones.
export const FAST = 1e9;
export const tip = (peakHz: number, rmsAmplitude: number, jitterRms: number | null = 0) => ({ peakHz, rmsAmplitude, jitterRms }) as NonNullable<HandMetrics["fingers"]["index"]["tip"]>;
export const measured = (hz = 6, size = 0.02): HandMetrics =>
  ({ valid: true, sourceFps: FAST, wrist: tip(hz, size / 4), fingers: Object.fromEntries(FINGERS.map((f) => [f, { tip: tip(hz, f === "index" ? size / 10 : size), flexion: {} }])) }) as unknown as HandMetrics;
export const FRAME = { size: 0.2, palm: 0.8 };

let n = 0;
export function step(scanId: string, pose: Pose, hand: StepHand, at: string, results: Partial<Record<"left" | "right", HandResult>> | null, over: Partial<StepWithResult> = {}): StepWithResult {
  const id = `st${n++}`;
  const s: StepWithResult = { id, scanId, pose, hand, orientation: "portrait", phoneMoved: false, startedAt: at, aborted: null, frameCount: 900, ...over };
  if (results) {
    s.result = { stepId: id, algorithmVersion: "x", hands: Object.fromEntries(Object.entries(results).map(([k, r]) => [k, { result: r, framing: FRAME }])) };
  }
  return s;
}

export function scan(id: string, startedAt: string, steps: StepWithResult[], over: Partial<HistoryScan> = {}): HistoryScan {
  return { id, startedAt, utcOffsetMin: 120, deviceId: "d", rating: 4, comment: "", lastMedication: null, durationS: 30, pointing: "together", skipped: [], appVersion: "dev", steps, ...over };
}

