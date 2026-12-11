import type { HandResult, SessionAnalysis } from "../capture/analyzeSession";
import type { Session } from "../capture/session";
import type { HandLabel } from "../capture/types";
import type { Store } from "./store";
import type { Step } from "./types";

export type FinishedStep =
  | { saved: false; error: unknown; session: Session } // not stored: offer it as a file, or it is lost
  | { saved: true; step: Step; result: HandResult }
  | { saved: true; step: Step; analysisError: unknown }; // stored: can be analysed later (see stepsToAnalyse)

/** Saves a recording first and analyses it after, so that nothing that goes wrong in the analysis can lose it. */
export async function finishStep(
  store: Store,
  { scanId, hand, session }: { scanId: string; hand: HandLabel; session: Session },
  analyse: (s: Session) => Promise<SessionAnalysis>,
): Promise<FinishedStep> {
  let step: Step;
  try {
    step = await store.saveStep(scanId, hand, session);
  } catch (error) {
    return { saved: false, error, session };
  }
  let result: HandResult;
  try {
    result = (await analyse(session))[hand];
  } catch (analysisError) {
    return { saved: true, step, analysisError };
  }
  await store.saveResult(step.id, result).catch(() => {}); // the recording is safe, and the result can be worked out again
  return { saved: true, step, result };
}

const BACKUP_EVERY_MS = 7 * 24 * 60 * 60 * 1000;

/** Whether to remind the user to make a backup. */
export function backupDue(lastBackupAt: string | null, scanCount: number, now = new Date()): boolean {
  if (scanCount === 0) return false;
  return lastBackupAt === null || now.getTime() - Date.parse(lastBackupAt) > BACKUP_EVERY_MS;
}
