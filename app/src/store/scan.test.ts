import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { HandMetrics } from "../dsp/analyze";
import { about, testSession } from "../test/session";
import { differentFraming, seriesAt } from "./marks";
import { Store } from "./store";
import type { Series, StepResult } from "./types";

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

describe("framing references", () => {
  it("are the first measured step of each pose and hand, kept after", async () => {
    const a = await scan();
    const first = await store.saveStep(a.id, about("right"), testSession());
    const second = await store.saveStep(a.id, about("right"), testSession());
    const left = await store.saveStep(a.id, about("left"), testSession());
    await store.saveResult(first.id, { right: framed(0.2) });
    await store.saveResult(second.id, { right: framed(0.3) });
    await store.saveResult(left.id, { left: { result: { reason: "low_fps" }, framing: { size: 0.2, palm: 0.8 } } }); // not measured
    expect((await store.history()).series[0]!.reference).toEqual({ "fingers_up/right/right": first.id });
  });

  it("are kept apart for pose 4 together and one at a time", async () => {
    const a = await scan();
    const both = await store.saveStep(a.id, about("both", { pose: "pointing" }), testSession());
    const one = await store.saveStep(a.id, about("left", { pose: "pointing" }), testSession());
    await store.saveResult(both.id, { right: framed(0.1), left: framed(0.1) });
    await store.saveResult(one.id, { left: framed(0.1) });
    expect((await store.history()).series[0]!.reference).toEqual({
      "pointing/both/right": both.id, "pointing/both/left": both.id, "pointing/left/left": one.id,
    });
  });

  it("are never a step where the phone was moved", async () => {
    const a = await scan();
    const s = await store.saveStep(a.id, about("right", { phoneMoved: true }), testSession());
    await store.saveResult(s.id, { right: framed(0.2) });
    expect((await store.history()).series[0]!.reference).toEqual({});
  });

  it("go when their scan is deleted", async () => {
    const a = await scan(), b = await scan(1);
    const s = await store.saveStep(a.id, about("right"), testSession());
    await store.saveStep(b.id, about("right"), testSession());
    await store.saveResult(s.id, { right: framed(0.2) });
    await store.deleteScan(a.id);
    expect((await store.history()).series[0]!.reference).toEqual({});
  });
});

describe("differentFraming", () => {
  const series: Series = { id: "s", startedAt: "", deviceId: "", note: "", reference: { "fingers_up/right/right": "ref" }, repeatable: null };
  const results: Record<string, StepResult> = {
    ref: { stepId: "ref", algorithmVersion: "", hands: { right: framed(0.2) } },
    near: { stepId: "near", algorithmVersion: "", hands: { right: framed(0.23) } },
    far: { stepId: "far", algorithmVersion: "", hands: { right: framed(0.3) } },
    bad: { stepId: "bad", algorithmVersion: "", hands: { right: { result: { reason: "no_hand" }, framing: null } } },
  };
  const step = (id: string, over = {}) => ({ id, scanId: "x", startedAt: "", aborted: null, frameCount: 1, ...about("right"), ...over });
  const mark = (id: string, over = {}) => differentFraming(step(id, over), results[id], series, (sid) => results[sid]);

  it("compares a step with its reference", () => {
    expect(mark("ref")).toEqual({ right: false });
    expect(mark("near")).toEqual({ right: false });
    expect(mark("far")).toEqual({ right: true });
  });

  it("can't tell without a measurement or a reference", () => {
    expect(mark("bad")).toEqual({ right: null });
    expect(differentFraming(step("near", { pose: "rest" }), results.near, series, (sid) => results[sid])).toEqual({ right: null });
  });

  it("is always different when the user said the phone moved", () => {
    expect(mark("near", { phoneMoved: true })).toEqual({ right: true });
  });

  it("finds a scan's series by date", () => {
    const s = (id: string, startedAt: string) => ({ ...series, id, startedAt });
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
