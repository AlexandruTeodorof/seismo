// What Seismo keeps on the device. Pure types; ids are random UUIDs, so backups from two devices can be merged.
import type { HandResult } from "../capture/analyzeSession";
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
  durationS: number; // length chosen, per hand
  appVersion: string;
}

/** One hand's recording within a scan, without the recording itself. */
export interface Step {
  id: string;
  scanId: string;
  hand: HandLabel; // the hand asked for
  condition: "outstretched";
  framing: "close";
  startedAt: string; // ISO, UTC
  aborted: SessionMeta["aborted"];
  frameCount: number;
}

/** Kept apart from Step because it is about 1 MB, and the history lists every step. */
export interface Recording {
  stepId: string;
  session: Session;
}

export interface StepResult {
  stepId: string;
  algorithmVersion: string;
  result: HandResult;
}

/** Scans made with one phone position. */
export interface Series {
  id: string;
  startedAt: string; // ISO, UTC
  deviceId: string;
  note: string;
  reference: Record<HandLabel, string | null>; // the step that sets the framing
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
