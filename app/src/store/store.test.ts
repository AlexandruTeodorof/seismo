import "fake-indexeddb/auto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "../capture/session";
import { ALGORITHM_VERSION } from "../dsp/types";
import { testSession } from "../test/session";
import { backupDue, finishStep } from "./steps";
import { Store } from "./store";

let store: Store;
let name = 0;
beforeEach(() => (store = new Store(`test-${name++}`)));
afterEach(() => store.close());

let minute = 0; // each scan is made a minute after the last
const scan = (over = {}) =>
  store.startScan({ rating: 4, comment: "", lastMedication: null, durationS: 30, ...over }, new Date(Date.UTC(2026, 11, 21, 8, minute++)));
const reopen = () => {
  store.close();
  store = new Store(`test-${name - 1}`);
};

describe("scans", () => {
  it("keeps everything after the app is closed and reopened", async () => {
    const a = await scan({ rating: 7, comment: "after coffee", lastMedication: "2026-12-21T08:00:00.000Z" });
    const session = testSession();
    const step = await store.saveStep(a.id, "right", session);
    await store.saveResult(step.id, { reason: "low_fps" });
    reopen();
    const [got] = (await store.history()).scans;
    expect(got).toMatchObject({ ...a, rating: 7, comment: "after coffee", durationS: 30, appVersion: "dev" });
    expect(got!.steps).toEqual([{ ...step, result: { stepId: step.id, algorithmVersion: ALGORITHM_VERSION, result: { reason: "low_fps" } } }]);
    expect(await store.getSession(step.id)).toEqual(session);
  });

  it("stores the local time zone and the same device every time", async () => {
    const a = await scan(), b = await scan();
    expect(a.utcOffsetMin).toBe(0 - new Date().getTimezoneOffset());
    reopen();
    expect((await scan()).deviceId).toBe(a.deviceId);
    expect(b.deviceId).toBe(a.deviceId);
  });

  it("lists the newest first, with steps in the order they were made", async () => {
    const a = await scan(), b = await scan();
    const r = await store.saveStep(a.id, "right", testSession({ createdAt: "2026-12-21T10:00:00.000Z" }));
    const l = await store.saveStep(a.id, "left", testSession({ createdAt: "2026-12-21T10:01:00.000Z" }));
    const { scans } = await store.history();
    expect(scans.map((s) => s.id)).toEqual([b.id, a.id]);
    expect(scans[1]!.steps.map((s) => s.id)).toEqual([r.id, l.id]);
  });

  it("refuses a rating that is not 0 to 10", async () => {
    for (const rating of [-1, 11, NaN]) await expect(scan({ rating })).rejects.toThrow("rating");
    expect((await store.history()).scans).toEqual([]);
  });

  it("lets a comment change, but not a rating", async () => {
    const a = await scan({ rating: 3 });
    await store.editComment(a.id, "new");
    expect((await store.history()).scans[0]).toMatchObject({ comment: "new", rating: 3 });
  });

  it("discards a rating without a recording, and only that", async () => {
    const empty = await scan(), full = await scan();
    await store.saveStep(full.id, "right", testSession());
    await store.discardIfEmpty(empty.id);
    await store.discardIfEmpty(full.id);
    expect((await store.history()).scans.map((s) => s.id)).toEqual([full.id]);
  });

  it("clears out ratings left behind when the app was closed, but not one just given", async () => {
    const at = (h: number, m: number) => new Date(Date.UTC(2026, 11, 21, h, m));
    const give = (d: Date) => store.startScan({ rating: 4, comment: "", lastMedication: null, durationS: 30 }, d);
    await give(at(8, 0)); // left behind
    const full = await give(at(8, 1));
    await store.saveStep(full.id, "right", testSession());
    const fresh = await give(at(9, 30));
    await store.discardAbandoned(at(10, 0));
    expect((await store.history()).scans.map((s) => s.id)).toEqual([fresh.id, full.id]);
  });

  it("deletes a scan with all it holds, and nothing else", async () => {
    const a = await scan(), b = await scan();
    const sa = await store.saveStep(a.id, "right", testSession());
    const sb = await store.saveStep(b.id, "right", testSession());
    await store.saveResult(sa.id, null);
    await store.putSeries({ id: "s", startedAt: "2026-12-13T00:00:00.000Z", deviceId: "d", note: "", reference: { left: sb.id, right: sa.id }, repeatable: null });
    await store.deleteScan(a.id);
    const h = await store.history();
    expect(h.scans.map((s) => s.id)).toEqual([b.id]);
    expect(h.series[0]!.reference).toEqual({ left: sb.id, right: null });
    expect(await store.getSession(sa.id)).toBeNull();
    expect(await store.getSession(sb.id)).not.toBeNull();
  });
});

describe("steps", () => {
  it("keeps two hands with one label, rejected frames, times, depth and the abort reason", async () => {
    const a = await scan();
    const session = testSession({ aborted: "hidden" });
    const step = await store.saveStep(a.id, "right", session);
    expect(step).toMatchObject({ scanId: a.id, hand: "right", aborted: "hidden", frameCount: session.frames.length });
    const got = (await store.getSession(step.id))!;
    expect(got.frames[0]!.hands).toHaveLength(2);
    expect(got.frames.some((f) => f.tS === null)).toBe(true);
    expect(got).toEqual(session);
  });

  it("refuses a step for a scan that does not exist", async () => {
    await expect(store.saveStep("nope", "right", testSession())).rejects.toThrow("scan");
  });

  it("stores nothing of a step that could not be stored whole", async () => {
    const a = await scan();
    failNextRecording();
    await expect(store.saveStep(a.id, "right", testSession())).rejects.toThrow("full");
    expect((await store.history()).scans[0]!.steps).toEqual([]);
  });

  it("drops a result that arrives after its scan was deleted", async () => {
    const a = await scan();
    const step = await store.saveStep(a.id, "right", testSession());
    await store.deleteScan(a.id);
    await store.saveResult(step.id, null);
    expect(await (await store.exportBackup()).blob.text()).not.toContain(step.id);
  });

  it("lists steps without a result from the current algorithm", async () => {
    const a = await scan();
    const none = await store.saveStep(a.id, "right", testSession());
    const old = await store.saveStep(a.id, "left", testSession());
    const now = await store.saveStep(a.id, "left", testSession());
    await store.saveResult(now.id, null);
    await store.saveResult(old.id, null, "0.9.0");
    expect((await store.stepsToAnalyse()).sort()).toEqual([none.id, old.id].sort());
  });
});

/** Makes the next write of a recording fail, as when the phone is full. */
function failNextRecording(): void {
  vi.spyOn((store as any).db.recordings, "add").mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"));
}

describe("finishStep", () => {
  it("saves before analysing, so a crash keeps the recording", async () => {
    const a = await scan();
    const analyse = vi.fn(async (_s: Session) => {
      expect((await store.history()).scans[0]!.steps).toHaveLength(1);
      throw new Error("crash");
    });
    const out = await finishStep(store, { scanId: a.id, hand: "right", session: testSession() }, analyse);
    expect(out).toMatchObject({ saved: true, analysisError: new Error("crash") });
    expect(await store.stepsToAnalyse()).toHaveLength(1);
  });

  it("saves the result of the hand asked for", async () => {
    const a = await scan();
    const left = { reason: "low_fps" } as const, right = { reason: "no_hand" } as const;
    const out = await finishStep(store, { scanId: a.id, hand: "right", session: testSession() }, async () => ({ left, right, aborted: null }));
    expect(out).toMatchObject({ saved: true, result: right });
    expect((await store.history()).scans[0]!.steps[0]!.result!.result).toEqual(right);
  });

  it("hands the recording back when it cannot be saved, without analysing it", async () => {
    const a = await scan();
    failNextRecording();
    const session = testSession(), analyse = vi.fn();
    const out = await finishStep(store, { scanId: a.id, hand: "right", session }, analyse);
    expect(out).toMatchObject({ saved: false, session });
    expect(analyse).not.toHaveBeenCalled();
  });

  it("still counts as saved when only the result cannot be saved", async () => {
    const a = await scan();
    vi.spyOn(store, "saveResult").mockRejectedValueOnce(new Error("full"));
    const out = await finishStep(store, { scanId: a.id, hand: "right", session: testSession() }, async () => ({ left: null, right: null, aborted: null }));
    expect(out).toMatchObject({ saved: true, result: null });
  });
});

describe("series and milestones", () => {
  it("can be added, edited, listed by date and deleted", async () => {
    const m = { id: "1", date: "2027-01-15", type: "visit", name: "", dose: "", note: "" } as const;
    await store.putMilestone(m);
    await store.putMilestone({ ...m, id: "2", date: "2026-11-01", type: "medication_started", name: "X", dose: "10 mg" });
    await store.putMilestone({ ...m, note: "bring chart" });
    expect((await store.history()).milestones.map((x) => [x.id, x.note])).toEqual([["2", ""], ["1", "bring chart"]]);
    await store.deleteMilestone("2");
    expect((await store.history()).milestones).toHaveLength(1);
    await store.putSeries({ id: "s", startedAt: "2026-12-13T00:00:00.000Z", deviceId: "d", note: "desk", reference: { left: null, right: null }, repeatable: null });
    await store.deleteSeries("s");
    expect((await store.history()).series).toEqual([]);
  });
});

describe("backup reminder", () => {
  const now = new Date("2026-12-31T12:00:00.000Z");
  it("is due over 7 days after the last backup, or when there has been none", () => {
    expect(backupDue("2026-12-24T12:00:00.000Z", 5, now)).toBe(false);
    expect(backupDue("2026-12-24T11:59:00.000Z", 5, now)).toBe(true);
    expect(backupDue(null, 1, now)).toBe(true);
    expect(backupDue(null, 0, now)).toBe(false);
  });
  it("remembers the last backup", async () => {
    expect(await store.lastBackupAt()).toBeNull();
    await store.markBackedUp(now);
    reopen();
    expect(await store.lastBackupAt()).toBe(now.toISOString());
  });
});

describe("Dexie", () => {
  it("is imported by the storage module only", () => {
    const src = fileURLToPath(new URL("..", import.meta.url));
    const users = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts") && /from\s+["']dexie["']/.test(readFileSync(src + f, "utf8")));
    expect(users).toEqual(["store/db.ts"]);
  });
});
