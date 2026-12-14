// Everything Seismo saves, on this device only. Pages use this class and never the database itself.
import type { Pose, StepHand } from "../capture/poses";
import type { Session } from "../capture/session";
import { ALGORITHM_VERSION } from "../dsp/types";
import { BackupWriter } from "./backup";
import { SeismoDb } from "./db";
import { isMeasured, seriesAt } from "./marks";
import { referenceKey, type History, type Milestone, type Scan, type Series, type Step, type StepResult, type StepWithResult } from "./types";

export type NewScan = Pick<Scan, "rating" | "comment" | "lastMedication" | "durationS" | "pointing">;
export type NewStep = Pick<Step, "pose" | "hand" | "orientation" | "phoneMoved">;

export class Store {
  private db: SeismoDb;

  constructor(name = "seismo") {
    this.db = new SeismoDb(name);
  }

  close(): void {
    this.db.close();
  }

  // ---- scans ----
  /** Saves the rating, before anything is measured. The first scan also starts the first series. */
  startScan(scan: NewScan, now = new Date()): Promise<Scan> {
    const { db } = this;
    return db.transaction("rw", db.scans, db.series, db.settings, async () => {
      if (!(scan.rating >= 0 && scan.rating <= 10)) throw new Error(`rating must be 0 to 10, not ${scan.rating}`);
      const deviceId = await this.deviceId();
      const row: Scan = {
        ...scan,
        id: crypto.randomUUID(),
        startedAt: now.toISOString(),
        utcOffsetMin: 0 - now.getTimezoneOffset(),
        deviceId,
        skipped: [],
        appVersion: import.meta.env.VITE_APP_VERSION ?? "dev",
      };
      if ((await db.series.count()) === 0) {
        await db.series.add({ id: crypto.randomUUID(), startedAt: row.startedAt, deviceId, note: "", reference: {}, repeatable: null });
      }
      await db.scans.add(row);
      return row;
    });
  }

  /** The user chose not to record this step. */
  async skipStep(scanId: string, pose: Pose, hand: StepHand, now = new Date()): Promise<void> {
    const { db } = this;
    await db.transaction("rw", db.scans, async () => {
      const scan = await db.scans.get(scanId);
      if (!scan) throw new Error(`no scan ${scanId}`);
      await db.scans.update(scanId, { skipped: [...scan.skipped, { pose, hand, at: now.toISOString() }] });
    });
  }

  async editComment(scanId: string, comment: string): Promise<void> {
    await this.db.scans.update(scanId, { comment });
  }

  /** For leaving a scan: a rating without a recording is worth nothing. */
  async discardIfEmpty(scanId: string): Promise<void> {
    const { db } = this;
    await db.transaction("rw", db.scans, db.steps, async () => {
      if ((await db.steps.where({ scanId }).count()) === 0) await db.scans.delete(scanId);
    });
  }

  /** For opening the app: ratings left over an hour ago, because the phone closed the app before anything was recorded. */
  async discardAbandoned(now = new Date()): Promise<void> {
    const { db } = this;
    await db.transaction("rw", db.scans, db.steps, async () => {
      const old = await db.scans.where("startedAt").below(new Date(now.getTime() - 60 * 60_000).toISOString()).primaryKeys();
      const used = new Set((await db.steps.toArray()).map((s) => s.scanId));
      await db.scans.bulkDelete(old.filter((id) => !used.has(id)));
    });
  }

  async deleteScan(scanId: string): Promise<void> {
    const { db } = this;
    await db.transaction("rw", [db.scans, db.steps, db.recordings, db.results, db.series], async () => {
      const stepIds = await db.steps.where({ scanId }).primaryKeys();
      await Promise.all([db.scans.delete(scanId), db.steps.bulkDelete(stepIds), db.recordings.bulkDelete(stepIds), db.results.bulkDelete(stepIds)]);
      await db.series.toCollection().modify((s) => {
        for (const [key, id] of Object.entries(s.reference)) if (stepIds.includes(id)) delete s.reference[key as keyof Series["reference"]];
      });
    });
  }

  // ---- steps ----
  /** Saves one recording, whole or not at all. Rejects when it can't (e.g. the phone is full). */
  saveStep(scanId: string, about: NewStep, session: Session): Promise<Step> {
    const { db } = this;
    const step: Step = {
      id: crypto.randomUUID(),
      scanId,
      pose: about.pose,
      hand: about.hand,
      orientation: about.orientation,
      phoneMoved: about.phoneMoved,
      startedAt: session.meta.createdAt,
      aborted: session.meta.aborted,
      frameCount: session.frames.length,
    };
    return db.transaction("rw", db.scans, db.steps, db.recordings, async () => {
      const scan = await db.scans.get(scanId);
      if (!scan) throw new Error(`no scan ${scanId}`);
      // recorded after all: no longer skipped
      const skipped = scan.skipped.filter((x) => x.pose !== step.pose || x.hand !== step.hand);
      if (skipped.length !== scan.skipped.length) await db.scans.update(scanId, { skipped });
      await db.steps.add(step);
      await db.recordings.add({ stepId: step.id, session });
      return step;
    });
  }

  async getSession(stepId: string): Promise<Session | null> {
    return (await this.db.recordings.get(stepId))?.session ?? null;
  }

  /**
   * Saves what was measured. A hand measured with no "I moved the phone" becomes the framing reference of its
   * pose and hand when its series has none yet.
   */
  async saveResult(stepId: string, hands: StepResult["hands"], algorithmVersion = ALGORITHM_VERSION): Promise<void> {
    const { db } = this;
    await db.transaction("rw", [db.scans, db.steps, db.results, db.series], async () => {
      const step = await db.steps.get(stepId);
      if (!step) return; // the scan may have been deleted while this was being worked out
      await db.results.put({ stepId, algorithmVersion, hands });
      const scan = await db.scans.get(step.scanId);
      const series = scan && seriesAt(await db.series.toArray(), scan.startedAt);
      if (!series || step.phoneMoved) return;
      let changed = false;
      for (const [hand, outcome] of Object.entries(hands)) {
        const key = referenceKey(step.pose, step.hand, hand as keyof typeof hands);
        if (series.reference[key] || !outcome.framing || !isMeasured(outcome.result)) continue;
        series.reference[key] = stepId;
        changed = true;
      }
      if (changed) await db.series.put(series);
    });
  }

  /** Steps never analysed (the analysis failed, or the app was closed), or analysed by an older algorithm. */
  async stepsToAnalyse(): Promise<string[]> {
    const { db } = this;
    return db.transaction("r", db.steps, db.results, async () => {
      const done = new Set((await db.results.toArray()).filter((r) => r.algorithmVersion === ALGORITHM_VERSION).map((r) => r.stepId));
      return (await db.steps.toCollection().primaryKeys()).filter((id) => !done.has(id));
    });
  }

  // ---- series and milestones ----
  async putSeries(s: Series): Promise<void> {
    await this.db.series.put(s);
  }

  async deleteSeries(id: string): Promise<void> {
    await this.db.series.delete(id);
  }

  async putMilestone(m: Milestone): Promise<void> {
    await this.db.milestones.put(m);
  }

  async deleteMilestone(id: string): Promise<void> {
    await this.db.milestones.delete(id);
  }

  // ---- history ----
  /** Everything but the recordings themselves. */
  history(): Promise<History> {
    const { db } = this;
    return db.transaction("r", [db.scans, db.steps, db.results, db.series, db.milestones], async () => {
      const results = new Map((await db.results.toArray()).map((r) => [r.stepId, r]));
      const steps = (await db.steps.toArray()).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
      const byScan = new Map<string, StepWithResult[]>();
      for (const s of steps) {
        const result = results.get(s.id);
        const list = byScan.get(s.scanId) ?? [];
        list.push(result ? { ...s, result } : s);
        byScan.set(s.scanId, list);
      }
      return {
        scans: (await db.scans.orderBy("startedAt").reverse().toArray()).map((s) => ({ ...s, steps: byScan.get(s.id) ?? [] })),
        series: await db.series.orderBy("startedAt").toArray(),
        milestones: await db.milestones.orderBy("date").toArray(),
      };
    });
  }

  // ---- backup ----
  /** One file with everything. Once the user has really kept it, call markBackedUp. */
  async exportBackup(now = new Date()): Promise<{ blob: Blob; fileName: string }> {
    const { db } = this;
    const out = new BackupWriter();
    const parts: BlobPart[] = [out.start(now.toISOString())];
    // One transaction, so the file can't mix before and after of a change.
    await db.transaction("r", [db.scans, db.steps, db.recordings, db.results, db.series, db.milestones], async () => {
      for (const t of ["scans", "steps", "results", "series", "milestones"] as const) {
        for (const row of await db.table(t).toArray()) parts.push(out.record(t, row));
      }
      // One recording at a time, each in its own Blob, to keep them out of memory.
      for (const id of await db.recordings.toCollection().primaryKeys()) {
        parts.push(new Blob([out.record("recordings", (await db.recordings.get(id))!)]));
      }
    });
    parts.push(out.end());
    const stamp = now.toISOString().replace(/\.\d+/, "").replace(/:/g, "-");
    return { blob: new Blob(parts, { type: "application/json" }), fileName: `seismo-backup-${stamp}.json` };
  }

  async markBackedUp(now = new Date()): Promise<void> {
    await this.db.settings.put({ key: "lastBackupAt", value: now.toISOString() });
  }

  async lastBackupAt(): Promise<string | null> {
    return (await this.db.settings.get("lastBackupAt"))?.value ?? null;
  }

  // ---- device ----
  private async deviceId(): Promise<string> {
    const known = await this.db.settings.get("deviceId");
    if (known) return known.value;
    const value = crypto.randomUUID();
    await this.db.settings.add({ key: "deviceId", value });
    return value;
  }
}

/** Asks the browser not to clear Seismo's data when space runs low; true if it agrees. */
export async function askToKeepData(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
