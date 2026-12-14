// On opening the app: clear ratings left behind, and analyse recordings that never were (or were by an older algorithm).
import type { SessionAnalysis } from "../capture/analyzeSession";
import type { Session } from "../capture/session";
import { stepHands } from "../store/steps";
import type { Store } from "../store/store";

export interface TidyDeps {
  store: Pick<Store, "discardAbandoned" | "stepsToAnalyse" | "history" | "getSession" | "saveResult">;
  analyse(s: Session): Promise<SessionAnalysis>;
  openScans(): Promise<Set<string> | null>; // null: can't tell, so nothing is discarded
  scanning(): boolean; // a scan is running here: its own recordings come first, so the rest waits for the next opening
}

export async function tidyUp({ store, analyse, openScans, scanning }: TidyDeps): Promise<void> {
  const open = await openScans().catch(() => null);
  if (open) await store.discardAbandoned(new Date(), open).catch(() => {});
  const ids = await store.stepsToAnalyse().catch(() => [] as string[]);
  if (ids.length === 0) return;
  const steps = new Map((await store.history()).scans.flatMap((s) => s.steps).map((s) => [s.id, s]));
  for (const id of ids) {
    if (scanning()) return;
    const step = steps.get(id);
    const session = step && (await store.getSession(id));
    if (!step || !session || scanning()) continue;
    try {
      await store.saveResult(id, stepHands(step, await analyse(session)));
    } catch {
      // tried again next time
    }
  }
}
