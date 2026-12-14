// What Seismo keeps on the device. Pure types; ids are random UUIDs, so backups from two devices can be merged.
import type { HandResult } from "../capture/analyzeSession";
import type { Framing } from "../capture/framing";
import type { Orientation, Pointing, Pose, StepHand } from "../capture/poses";
import type { Session, SessionMeta } from "../capture/session";
import type { HandLabel } from "../capture/types";

export interface Scan {
  id: string;
  startedAt: string; // ISO, UTC
  utcOffsetMin: number; // local time minus UTC when it was made
  deviceId: string;
  rating: number; // 0 to 10, given before anything was measured; never changes
  comment: string;
  lastMedication: string | null; // ISO
  durationS: number; // length chosen, per recording
  pointing: Pointing; // fingers pointing: both hands together, or one at a time
  skipped: SkippedStep[]; // steps the user chose not to record
  appVersion: string;
}

export interface SkippedStep {
  pose: Pose;
  hand: StepHand;
  at: string; // ISO, UTC
}

/** One recording within a scan (one pose, one hand or both), without the recording itself. */
export interface Step {
  id: string;
  scanId: string;
  pose: Pose;
  hand: StepHand; // the hand asked for
  orientation: Orientation; // of the phone, from the picture
  phoneMoved: boolean; // the user said the phone was moved (older scans; the button was removed 2026-12-14, so new steps say false)
  startedAt: string; // ISO, UTC
  aborted: SessionMeta["aborted"];
  frameCount: number;
}

/** Kept apart from Step because it is about 1 MB, and the history lists every step. */
export interface Recording {
  stepId: string;
  session: Session;
}

/** One hand of a step, measured. */
export interface HandOutcome {
  result: HandResult;
  framing: Framing | null;
}

export interface StepResult {
  stepId: string;
  algorithmVersion: string;
  hands: Partial<Record<HandLabel, HandOutcome>>; // the hands the step asked for
}

/** Framing references are kept per pose, per step hand, per hand: "pointing/both/left". */
export type ReferenceKey = `${Pose}/${StepHand}/${HandLabel}`;
export const referenceKey = (pose: Pose, step: StepHand, hand: HandLabel): ReferenceKey => `${pose}/${step}/${hand}`;

/** Scans made with one phone position. A scan belongs to the latest series that started before it. */
export interface Series {
  id: string;
  startedAt: string; // ISO, UTC
  deviceId: string;
  note: string;
  reference: Partial<Record<ReferenceKey, string>>; // no longer set (2026-12-14): framing is compared with recent scans (store/marks.ts); kept for older data
  repeatable: boolean | null; // passed the repeatability check; null: not done
}

export type MilestoneType = "medication_started" | "medication_changed" | "medication_stopped" | "injection" | "visit" | "other";

export interface Milestone {
  id: string;
  date: string; // YYYY-MM-DD
  type: MilestoneType;
  name: string;
  dose: string;
  note: string;
}

/** Everything a backup holds. */
export interface Tables {
  scans: Scan;
  steps: Step;
  recordings: Recording;
  results: StepResult;
  series: Series;
  milestones: Milestone;
}
export const TABLES = ["scans", "steps", "recordings", "results", "series", "milestones"] as const satisfies readonly (keyof Tables)[];

export type StepWithResult = Step & { result?: StepResult };
export interface History {
  scans: (Scan & { steps: StepWithResult[] })[]; // newest first
  series: Series[]; // oldest first
  milestones: Milestone[]; // oldest first
}
