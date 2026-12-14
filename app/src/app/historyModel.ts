// What the history screens show, worked out from the store's History. Pure: no DOM or database.
import { removeJitter } from "../dsp/spectral";
import type { HandResult } from "../capture/analyzeSession";
import { handsOf, POSES, type Pose } from "../capture/poses";
import type { HandLabel } from "../capture/types";
import type { Finger } from "../dsp/types";
import { differentFraming, isMeasured, recorded, type Recorded } from "../store/marks";
import type { History, Milestone, Scan, StepWithResult } from "../store/types";

/**
 * One hand of one pose in a scan. measured: filled mark; framing: measured, framed differently (hollow);
 * problem: recorded but not measured (amber); pending: recorded, not analysed yet; skipped; none: not recorded.
 */
export type Mark = "measured" | "framing" | "problem" | "pending" | "skipped" | "none";

export const HANDS: readonly HandLabel[] = ["right", "left"];

export interface PoseMarks {
  pose: Pose;
  hands: { hand: HandLabel; mark: Mark }[]; // right, then left
}

export type HistoryScan = History["scans"][number];

export type TimelineItem = { kind: "scan"; scan: HistoryScan; poses: PoseMarks[] } | { kind: "milestone"; milestone: Milestone };

/** Sorts in local time: a scan by when it was made where it was made, a milestone from the start of its day. */
function localKey(iso: string, offsetMin: number): string {
  return new Date(Date.parse(iso) + offsetMin * 60_000).toISOString().slice(0, 19);
}

/** Newest first: scans and milestones. */
export function timeline(h: History): TimelineItem[] {
  const all = recorded(h.scans);
  const items: { key: string; order: number; item: TimelineItem }[] = [];
  for (const scan of h.scans) items.push({ key: localKey(scan.startedAt, scan.utcOffsetMin), order: 1, item: { kind: "scan", scan, poses: poseMarks(scan, h, all) } });
  for (const milestone of h.milestones) items.push({ key: `${milestone.date}T00:00:00`, order: 0, item: { kind: "milestone", milestone } });
  // same moment: the scan above the milestone
  return items.sort((a, b) => b.key.localeCompare(a.key) || b.order - a.order).map((x) => x.item);
}

/** The latest recording of this pose that asked for this hand (a redo replaces the one before). */
function latest(steps: StepWithResult[], pose: Pose, hand: HandLabel): StepWithResult | undefined {
  return steps.filter((s) => s.pose === pose && handsOf(s.hand).includes(hand)).sort((a, b) => a.startedAt.localeCompare(b.startedAt)).at(-1);
}

function markOf(step: StepWithResult, hand: HandLabel, deviceId: string, all: readonly Recorded[]): Mark {
  if (!step.result) return "pending";
  const outcome = step.result.hands[hand];
  if (!isMeasured(outcome?.result)) return "problem";
  return differentFraming(step, step.result, deviceId, all)[hand] ? "framing" : "measured";
}

/** Per pose, per hand: what the scan holds. */
export function poseMarks(scan: HistoryScan, h: History, all = recorded(h.scans)): PoseMarks[] {
  return POSES.map((pose) => ({
    pose,
    hands: HANDS.map((hand) => {
      const step = latest(scan.steps, pose, hand);
      if (step) return { hand, mark: markOf(step, hand, scan.deviceId, all) };
      const skipped = scan.skipped.some((x) => x.pose === pose && handsOf(x.hand).includes(hand));
      return { hand, mark: skipped ? "skipped" : "none" };
    }),
  }));
}

// ---- one scan in detail ----

/** Every finger, then the wrist: the whole hand's movement in the picture, so phone movement shows in it too (each fingertip
 * is measured against the wrist, which cancels it). */
export const SHOWN_PARTS: readonly (Finger | "wrist")[] = ["thumb", "index", "middle", "ring", "little", "wrist"];

/** Poses where the thumb is often partly hidden behind the hand, so its numbers are less certain. */
export const THUMB_HIDDEN_IN: readonly Pose[] = ["pointing", "rest"];

export interface FingerNumbers {
  finger: Finger | "wrist";
  hz: number | null; // main frequency
  /** Movement in the tremor band, as a % of the hand size (wrist to middle knuckle): with tracking jitter taken out; when
   * uncertain, the size with jitter still in, an upper bound ("at most"), so an unsure number never reads as no tremor. */
  sizePct: number | null;
  lessCertain: boolean; // the thumb in a pose that often hides it
  /** Why the numbers are unsure: jitter is at least half the movement, or jitter could not be measured (slow camera). */
  uncertain: "small" | "noise_unknown" | null;
}

export interface HandDetail {
  hand: HandLabel;
  mark: Mark;
  result: HandResult | undefined; // undefined: not analysed yet
  fingers: FingerNumbers[] | null; // null when not measured
}

export interface RecordingDetail {
  step: StepWithResult;
  replaced: boolean; // a later recording of the same pose and hand took its place
  hands: HandDetail[];
}

export interface ScanDetail {
  scan: HistoryScan;
  recordings: RecordingDetail[]; // in pose order, then hand, then time
  skipped: Scan["skipped"]; // skipped and never recorded afterwards
}

export function fingerNumbers(r: HandResult | undefined, pose?: Pose): FingerNumbers[] | null {
  if (!isMeasured(r)) return null;
  return SHOWN_PARTS.map((finger) => {
    const m = finger === "wrist" ? r.wrist : r.fingers[finger].tip;
    const lessCertain = finger === "thumb" && pose !== undefined && THUMB_HIDDEN_IN.includes(pose);
    if (!m) return { finger, hz: null, sizePct: null, lessCertain, uncertain: null };
    const raw = m.rmsAmplitude * 100;
    if (m.jitterRms === null) return { finger, hz: m.peakHz, sizePct: raw, lessCertain, uncertain: "noise_unknown" };
    const clean = removeJitter(m.rmsAmplitude, m.jitterRms); // as the lab shows it
    return clean.uncertain
      ? { finger, hz: m.peakHz, sizePct: raw, lessCertain, uncertain: "small" }
      : { finger, hz: m.peakHz, sizePct: clean.rms * 100, lessCertain, uncertain: null };
  });
}

export function scanDetail(scanId: string, h: History): ScanDetail | null {
  const scan = h.scans.find((s) => s.id === scanId);
  if (!scan) return null;
  const all = recorded(h.scans);
  const handOrder = (s: StepWithResult) => (s.hand === "right" ? 0 : s.hand === "left" ? 1 : 2);
  const steps = [...scan.steps].sort(
    (a, b) => POSES.indexOf(a.pose) - POSES.indexOf(b.pose) || handOrder(a) - handOrder(b) || a.startedAt.localeCompare(b.startedAt),
  );
  const recordings = steps.map((step) => ({
    step,
    replaced: handsOf(step.hand).every((hand) => latest(scan.steps, step.pose, hand)?.id !== step.id),
    hands: handsOf(step.hand).map((hand) => {
      const result = step.result?.hands[hand]?.result;
      return { hand, mark: markOf(step, hand, scan.deviceId, all), result: step.result ? result ?? null : undefined, fingers: fingerNumbers(result, step.pose) };
    }),
  }));
  return { scan, recordings, skipped: scan.skipped };
}

/** Whole days since the last backup, or null when there has never been one. */
export function daysSince(iso: string | null, now = new Date()): number | null {
  return iso === null ? null : Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 86_400_000));
}
