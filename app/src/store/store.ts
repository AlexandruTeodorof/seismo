// Everything Seismo saves, on this device only. Pages use this class and never the database itself.
import type { HandResult } from "../capture/analyzeSession";
import type { Session } from "../capture/session";
import type { HandLabel } from "../capture/types";
import { ALGORITHM_VERSION } from "../dsp/types";
import { BackupWriter } from "./backup";
import { SeismoDb } from "./db";
import type { History, Milestone, Scan, Series, Step, StepWithResult } from "./types";

export type NewScan = Pick<Scan, "rating" | "comment" | "lastMedication" | "durationS">;

export class Store {
  private db: SeismoDb;

  constructor(name = "seismo") {
    this.db = new SeismoDb(name);
  }

  close(): void {
    this.db.close();
  }

  // ---- scans ----
  /** Saves the rating, before anything is measured. */
  startScan(scan: NewScan, now = new Date()): Promise<Scan> {
    const { db } = this;
    return db.transaction("rw", db.scans, db.settings, async () => {
      if (!(scan.rating >= 0 && scan.rating <= 10)) throw new Error(`rating must be 0 to 10, not ${scan.rating}`);
      const row: Scan = {
        ...scan,
        id: crypto.randomUUID(),
        startedAt: now.toISOString(),
        utcOffsetMin: 0 - now.getTimezoneOffset(),
        deviceId: await this.deviceId(),
        appVersion: import.meta.env.VITE_APP_VERSION ?? "dev",
      };
      await db.scans.add(row);
      return row;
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
        for (const hand of ["left", "right"] as const) if (stepIds.includes(s.reference[hand]!)) s.reference[hand] = null;
      });
    });
  }

  // ---- steps ----
  /** Saves one hand's recording, whole or not at all. Rejects when it can't (e.g. the phone is full). */
  saveStep(scanId: string, hand: HandLabel, session: Session): Promise<Step> {
    const { db } = this;
    const step: Step = {
      id: crypto.randomUUID(),
      scanId,
      hand,
      condition: "outstretched",
      framing: "close",
      startedAt: session.meta.createdAt,
      aborted: session.meta.aborted,
      frameCount: session.frames.length,
    };
    return db.transaction("rw", db.scans, db.steps, db.recordings, async () => {
      if (!(await db.scans.get(scanId))) throw new Error(`no scan ${scanId}`);
      await db.steps.add(step);
      await db.recordings.add({ stepId: step.id, session });
      return step;
    });
  }

  async getSession(stepId: string): Promise<Session | null> {
    return (await this.db.recordings.get(stepId))?.session ?? null;
  }

  async saveResult(stepId: string, result: HandResult, algorithmVersion = ALGORITHM_VERSION): Promise<void> {
    const { db } = this;
    await db.transaction("rw", db.steps, db.results, async () => {
      // the scan may have been deleted while this was being worked out
      if (await db.steps.get(stepId)) await db.results.put({ stepId, algorithmVersion, result });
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
