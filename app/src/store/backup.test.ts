import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { about, testSession } from "../test/session";
import { parseBackup } from "./backup";
import { Store } from "./store";

let store: Store;
let name = 0;
beforeEach(() => (store = new Store(`backup-${name++}`)));
afterEach(() => store.close());

async function fill() {
  const a = await store.startScan({ rating: 4, comment: "quote \" and\nnew line", lastMedication: null, durationS: 30, pointing: "together" });
  const r = await store.saveStep(a.id, about("right"), testSession());
  const l = await store.saveStep(a.id, about("left"), testSession({ aborted: "stalled" }));
  await store.saveResult(r.id, { right: { result: { reason: "low_fps" }, framing: null } });
  await store.putMilestone({ id: "m", date: "2027-01-15", type: "visit", name: "", dose: "", note: "ă" });
  await store.putSeries({ id: "s", startedAt: "2026-12-13T00:00:00.000Z", deviceId: "d", note: "", reference: { "fingers_up/right/right": r.id }, repeatable: true });
  return { a, r, l };
}

describe("backup", () => {
  it("holds everything", async () => {
    const { a, r, l } = await fill();
    const b = await store.exportBackup(new Date("2026-12-21T10:00:00.000Z"));
    expect(b.fileName).toBe("seismo-backup-2026-12-21T10-00-00Z.json");
    const got = parseBackup(await b.blob.text());
    const h = await store.history();
    expect(got.createdAt).toBe("2026-12-21T10:00:00.000Z");
    expect(got.scans).toEqual([a]);
    expect(new Set(got.steps)).toEqual(new Set([r, l]));
    expect(got.results).toEqual([h.scans[0]!.steps.find((s) => s.id === r.id)!.result]);
    expect(got.milestones).toEqual(h.milestones);
    expect([...got.series].sort((x, y) => x.startedAt.localeCompare(y.startedAt))).toEqual(h.series);
    expect(got.counts).toEqual({ scans: 1, steps: 2, recordings: 2, results: 1, series: 2, milestones: 1 }); // the first scan starts a series
    for (const s of [r, l]) {
      const back = got.recordings.find((x) => x.stepId === s.id)!.session;
      const was = (await store.getSession(s.id))!;
      expect(back.meta).toEqual(was.meta);
      expect(back.frames.map((f) => [f.tS, f.times, f.hands.length])).toEqual(was.frames.map((f) => [f.tS, f.times, f.hands.length]));
      const x = back.frames[0]!.hands[1]!, y = was.frames[0]!.hands[1]!;
      for (const k of ["xy", "z", "world"] as const) x[k]!.forEach((v, i) => expect(v).toBeCloseTo(y[k]![i]!, 4));
    }
  });

  it("works with nothing in it", async () => {
    const got = parseBackup(await (await store.exportBackup()).blob.text());
    expect(got.scans).toEqual([]);
  });

  it("is not finished when the file is cut short", async () => {
    await fill();
    const text = await (await store.exportBackup()).blob.text();
    expect(() => parseBackup(text.slice(0, -40))).toThrow("cut short or damaged");
    expect(() => parseBackup("")).toThrow("cut short or damaged");
  });

  it("refuses a file with something missing", async () => {
    await fill();
    const whole = JSON.parse(await (await store.exportBackup()).blob.text());
    const damaged = (change: (b: any) => void) => {
      const b = structuredClone(whole);
      change(b);
      return () => parseBackup(JSON.stringify(b));
    };
    const at = (b: any, table: string) => b.records.findIndex((r: any) => r.table === table);
    expect(damaged((b) => b.records.splice(at(b, "scans"), 1))).toThrow("scans");
    expect(damaged((b) => (b.records.splice(at(b, "recordings"), 1), b.counts.recordings--))).toThrow("recording");
    expect(damaged((b) => b.records[at(b, "recordings")].row.session.frames.pop())).toThrow("frames");
    expect(damaged((b) => (b.records.splice(at(b, "scans"), 1), b.counts.scans--))).toThrow("scan");
    const stray = (table: string) => (b: any) => {
      b.records.push(structuredClone(b.records[at(b, table)]));
      b.records.at(-1).row.stepId = "nobody";
      b.counts[table]++;
    };
    expect(damaged(stray("recordings"))).toThrow("nobody");
    expect(damaged(stray("results"))).toThrow("nobody");
    for (const table of ["scans", "steps", "recordings", "results", "series", "milestones"]) {
      expect(damaged((b) => (b.records.push(b.records[at(b, table)]), b.counts[table]++))).toThrow("twice");
    }
    expect(damaged((b) => (b.formatVersion = 1))).toThrow("version 1");
    expect(damaged((b) => (b.format = "other"))).toThrow("not a Seismo backup");
    expect(damaged(() => {})).not.toThrow();
  });
});
