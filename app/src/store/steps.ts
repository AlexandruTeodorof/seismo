import type { SessionAnalysis } from "../capture/analyzeSession";
import { handsOf } from "../capture/poses";
import type { Session } from "../capture/session";
import type { NewStep, Store } from "./store";
import type { Step, StepResult } from "./types";

export type FinishedStep =
  | { saved: false; error: unknown; session: Session } // not stored: offer it as a file, or it is lost
  | { saved: true; step: Step; hands: StepResult["hands"] }
  | { saved: true; step: Step; analysisError: unknown }; // stored: can be analysed later (see stepsToAnalyse)

/** The hands a step asked for, from the analysis of its recording. */
export function stepHands(about: Pick<Step, "hand">, a: SessionAnalysis): StepResult["hands"] {
  return Object.fromEntries(handsOf(about.hand).map((hand) => [hand, { result: a[hand], framing: a.framing[hand] }]));
}

/** Saves a recording first and analyses it after, so that nothing that goes wrong in the analysis can lose it. */
export async function finishStep(
  store: Pick<Store, "saveStep" | "saveResult">,
  { scanId, about, session }: { scanId: string; about: NewStep; session: Session },
  analyse: (s: Session) => Promise<SessionAnalysis>,
): Promise<FinishedStep> {
  let step: Step;
  try {
    step = await store.saveStep(scanId, about, session);
  } catch (error) {
    return { saved: false, error, session };
  }
  let hands: StepResult["hands"];
  try {
    hands = stepHands(step, await analyse(session));
  } catch (analysisError) {
    return { saved: true, step, analysisError };
  }
  await store.saveResult(step.id, hands).catch(() => {}); // the recording is safe, and the result can be worked out again
  return { saved: true, step, hands };
}

const BACKUP_EVERY_MS = 7 * 24 * 60 * 60 * 1000;

/** Whether to remind the user to make a backup. */
export function backupDue(lastBackupAt: string | null, scanCount: number, now = new Date()): boolean {
  if (scanCount === 0) return false;
  return lastBackupAt === null || now.getTime() - Date.parse(lastBackupAt) > BACKUP_EVERY_MS;
}
