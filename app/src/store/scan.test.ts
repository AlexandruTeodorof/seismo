import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { HandMetrics } from "../dsp/analyze";
import { about, testSession } from "../test/session";
import { differentFraming, seriesAt, type Recorded } from "./marks";
import { Store } from "./store";
import type { Series, Step, StepResult } from "./types";

let store: Store;
let name = 0;
beforeEach(() => (store = new Store(`scan-${name++}`)));
afterEach(() => store.close());

const measured = { valid: true } as unknown as HandMetrics; // what analyzeHand gives; only "no reason" matters here
const framed = (size: number) => ({ result: measured, framing: { size, palm: 0.8 } });
const scan = (minute = 0) =>
  store.startScan({ rating: 4, comment: "", lastMedication: null, durationS: 30, pointing: "together" }, new Date(Date.UTC(2026, 11, 21, 8, minute)));

describe("a scan", () => {
  it("starts the first series when there is none, and only then", async () => {
    const a = await scan(0);
    await scan(1);
    const { series } = await store.history();
    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({ startedAt: a.startedAt, deviceId: a.deviceId, reference: {}, repeatable: null });
  });

  it("stores pose 4's choice and the steps skipped, in order", async () => {
    const a = await scan();
    await store.skipStep(a.id, "rest", "left", new Date("2026-12-21T08:05:00Z"));
    await store.skipStep(a.id, "pointing", "both", new Date("2026-12-21T08:06:00Z"));
    expect((await store.history()).scans[0]).toMatchObject({
      pointing: "together",
      skipped: [{ pose: "rest", hand: "left", at: "2026-12-21T08:05:00.000Z" }, { pose: "pointing", hand: "both", at: "2026-12-21T08:06:00.000Z" }],
    });
  });

  it("forgets a skip once that step is recorded after all", async () => {
    const a = await scan();
    await store.skipStep(a.id, "rest", "left");
    await store.skipStep(a.id, "rest", "right");
    await store.saveStep(a.id, about("left", { pose: "rest" }), testSession());
    expect((await store.history()).scans[0]!.skipped).toMatchObject([{ pose: "rest", hand: "right" }]);
  });

  it("stores each step's pose, hand, orientation and phone moved", async () => {
    const a = await scan();
    const s = await store.saveStep(a.id, about("both", { pose: "pointing", orientation: "portrait", phoneMoved: true }), testSession());
    expect(s).toMatchObject({ pose: "pointing", hand: "both", orientation: "portrait", phoneMoved: true });
  });
});

describe("differentFraming", () => {
  let n = 0;
  /** A measured recording of fingers up, right hand, at this minute, framed at this size (null: not measured). */
  const rec = (minute: number, size: number | null, over: Partial<Step> = {}, deviceId = "d"): Recorded => {
    const id = `r${n++}`;
    const step: Step = { id, scanId: `scan-${id}`, startedAt: new Date(Date.UTC(2026, 11, 21, 8, minute)).toISOString(), aborted: null, frameCount: 1, ...about("right"), ...over };
    const hands: StepResult["hands"] = size === null ? { right: { result: { reason: "no_hand" }, framing: null } } : { right: framed(size) };
    return { step, result: { stepId: id, algorithmVersion: "", hands }, deviceId };
  };
  const mark = (r: Recorded, all: Recorded[]) => differentFraming(r.step, r.result, r.deviceId, all);

  it("the first recording of a pose and hand sets the usual framing", () => {
    const r = rec(0, 0.2);
    expect(mark(r, [r])).toEqual({ right: false });
  });

  it("compares with the median of the recent recordings before it", () => {
    const all = [rec(0, 0.2), rec(1, 0.21), rec(2, 0.19)];
    const near = rec(3, 0.23), far = rec(4, 0.3);
    expect(mark(near, [...all, near, far])).toEqual({ right: false });
    expect(mark(far, [...all, near, far])).toEqual({ right: true });
  });

  it("gets used to a phone that stays in a new place after a few scans", () => {
    const all = [rec(0, 0.2), rec(1, 0.2), rec(2, 0.2), rec(3, 0.2), rec(4, 0.2)];
    for (let i = 0; i < 3; i++) all.push(rec(10 + i, 0.3)); // moved: marked while the old place is still most of the last 5
    expect(mark(all[5]!, all)).toEqual({ right: true });
    expect(mark(all[7]!, all)).toEqual({ right: true });
    const later = rec(20, 0.3);
    all.push(rec(14, 0.3), later); // now 4 of the last 5 are in the new place
    expect(mark(later, all)).toEqual({ right: false });
  });

  it("compares each pose only with itself, and only on the same device", () => {
    const all = [rec(0, 0.2), rec(1, 0.2, { pose: "rest" }), rec(2, 0.2, {}, "other phone")];
    const rest = rec(5, 0.4, { pose: "rest" });
    expect(mark(rest, [...all, rest])).toEqual({ right: true });
    const newPose = rec(7, 0.4, { pose: "arm_out" }); // a pose never recorded before
    expect(mark(newPose, [...all, newPose])).toEqual({ right: false });
    const other = rec(6, 0.4, {}, "other phone");
    expect(mark(other, [...all, other])).toEqual({ right: true }); // compared with the other phone's 0.2 only
    expect(mark(rec(8, 0.4, {}, "third phone"), all)).toEqual({ right: false });
  });

  it("skips recordings that were not measured, and can't tell for one that wasn't", () => {
    const all = [rec(0, 0.2), rec(1, null)];
    expect(mark(rec(2, 0.21), all)).toEqual({ right: false });
    expect(mark(rec(3, null), all)).toEqual({ right: null });
  });

  it("keeps fingers pointing together and one at a time apart", () => {
    const both = rec(0, 0.2, { pose: "pointing", hand: "both" });
    both.result!.hands.left = framed(0.2);
    const one = rec(1, 0.4, { pose: "pointing", hand: "right" });
    expect(mark(one, [both, one])).toEqual({ right: false });
  });

  it("is always different when the user said the phone moved", () => {
    expect(mark(rec(1, 0.2, { phoneMoved: true }), [rec(0, 0.2)])).toEqual({ right: true });
  });

  it("ignores tries in the same scan, and tries a later one in their scan replaced", () => {
    const old = [rec(0, 0.2), rec(1, 0.4, { scanId: "earlier" }), rec(2, 0.2, { scanId: "earlier" })]; // too close, then redone well
    const bad = rec(10, 0.4, { scanId: "today" });
    const redo = rec(11, 0.2, { scanId: "today" });
    const all = [...old, bad, redo];
    expect(mark(redo, all)).toEqual({ right: false }); // not judged against today's bad try
    expect(mark(bad, all)).toEqual({ right: true });
  });

  it("leaves a recording made after 'I moved the phone' out of the usual framing", () => {
    const all = [rec(0, 0.2), rec(1, 0.35, { phoneMoved: true }), rec(2, 0.35, { phoneMoved: true })];
    expect(mark(rec(3, 0.2), all)).toEqual({ right: false }); // back in the usual place: not marked
    expect(mark(rec(4, 0.35), all)).toEqual({ right: true }); // the odd place again, unannounced: marked
  });
});

describe("seriesAt", () => {
  it("finds a scan's series by date", () => {
    const s = (id: string, startedAt: string): Series => ({ id, startedAt, deviceId: "", note: "", reference: {}, repeatable: null });
    const all = [s("b", "2026-12-20"), s("a", "2026-12-13")];
    expect(seriesAt(all, "2026-12-15")!.id).toBe("a");
    expect(seriesAt(all, "2026-12-21")!.id).toBe("b");
    expect(seriesAt(all, "2026-12-01")!.id).toBe("a"); // older than every series: the first
  });
});

describe("the database", () => {
  it("brings version 1 data up to version 2", async () => {
    const dbName = `upgrade-${name++}`;
    const v1 = new Dexie(dbName);
    v1.version(1).stores({ scans: "id, startedAt", steps: "id, scanId", recordings: "stepId", results: "stepId", series: "id, startedAt", milestones: "id, date", settings: "key" });
    await v1.table("scans").add({ id: "a", startedAt: "2026-12-13T08:00:00.000Z", rating: 3 });
    await v1.table("steps").add({ id: "l", scanId: "a", hand: "left", condition: "outstretched", framing: "close", startedAt: "2026-12-13T08:01:00.000Z", aborted: null, frameCount: 1 });
    await v1.table("results").add({ stepId: "l", algorithmVersion: "1.5.0", result: { reason: "low_fps" } });
    await v1.table("series").add({ id: "s", startedAt: "2026-12-13T00:00:00.000Z", reference: { left: "l", right: null } });
    v1.close();

    const v2 = new Store(dbName);
    const h = await v2.history();
    v2.close();
    expect(h.scans[0]).toMatchObject({ pointing: "together", skipped: [] });
    expect(h.scans[0]!.steps[0]).toEqual({
      id: "l", scanId: "a", pose: "fingers_up", hand: "left", orientation: "landscape", phoneMoved: false,
      startedAt: "2026-12-13T08:01:00.000Z", aborted: null, frameCount: 1,
      result: { stepId: "l", algorithmVersion: "1.5.0", hands: { left: { result: { reason: "low_fps" }, framing: null } } },
    });
    expect(h.series[0]!.reference).toEqual({ "fingers_up/left/left": "l" });
  });
});
