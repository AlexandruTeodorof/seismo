import { describe, expect, it } from "vitest";
import type { History, Milestone } from "../store/types";
import { measured, scan, step } from "../test/history";
import { addDays, milestonesIn, MIN_USUAL, periodDays, quantile, ratingPoints, scanDay, trendPoints, usualRange, type TrendPoint } from "./trendModel";

const TODAY = "2026-12-30";

/** A scan on `day` (08:00 UTC, so 10:00 local at +120 min) with fingers up measured on both hands. */
function dayScan(id: string, day: string, rightSize: number, over: NonNullable<Parameters<typeof scan>[3]> = {}) {
  const at = `${day}T08:00:00.000Z`;
  return scan(id, at, [
    step(id, "fingers_up", "right", `${day}T08:01:00.000Z`, { right: measured(6, rightSize) }),
    step(id, "fingers_up", "left", `${day}T08:02:00.000Z`, { left: measured(5, 0.01) }),
  ], over);
}

const history = (scans: ReturnType<typeof scan>[], milestones: Milestone[] = []): History => ({ scans, series: [], milestones });

describe("periodDays", () => {
  it("counts presets back from today, today included; custom dates in either order; all is open", () => {
    expect(periodDays({ preset: "week" }, TODAY)).toEqual({ from: "2026-12-24", to: TODAY });
    expect(periodDays({ preset: "month" }, TODAY)).toEqual({ from: "2026-12-01", to: TODAY });
    expect(periodDays({ preset: "year" }, TODAY)).toEqual({ from: "2025-12-31", to: TODAY });
    expect(periodDays({ preset: "all" }, TODAY)).toEqual({ from: null, to: null });
    expect(periodDays({ from: "2026-12-20", to: "2026-12-10" }, TODAY)).toEqual({ from: "2026-12-10", to: "2026-12-20" });
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("trendPoints", () => {
  it("gives one point per scan and hand for the picked pose and part, oldest first, inside the period", () => {
    const h = history([dayScan("b", "2026-12-28", 0.03), dayScan("a", "2026-12-26", 0.02), dayScan("old", "2026-11-01", 0.05)]);
    const p = trendPoints(h, "fingers_up", "middle", { preset: "week" }, TODAY);
    expect(p.map((x) => `${x.scanId}:${x.hand}`)).toEqual(["a:right", "a:left", "b:right", "b:left"]);
    expect(p[0]).toMatchObject({ day: "2026-12-26", sizePct: expect.closeTo(2, 9), hz: 6, uncertain: false, framingDifferent: false });
    expect(trendPoints(h, "fingers_up", "index", { preset: "week" }, TODAY)[0]!.sizePct).toBeCloseTo(0.2, 9);
    expect(trendPoints(h, "fingers_up", "wrist", { preset: "week" }, TODAY)[0]!.sizePct).toBeCloseTo(0.5, 9);
    expect(trendPoints(h, "arm_out", "middle", { preset: "all" }, TODAY)).toEqual([]);
  });

  it("uses the scan's last try of the pose, and the scan's local day", () => {
    // 23:30 UTC on the 27th is the 28th at +120 min
    const s = scan("a", "2026-12-27T23:30:00.000Z", [
      step("a", "fingers_up", "right", "2026-12-27T23:31:00.000Z", { right: measured(6, 0.05) }),
      step("a", "fingers_up", "right", "2026-12-27T23:33:00.000Z", { right: measured(6, 0.02) }),
    ]);
    expect(scanDay(s)).toBe("2026-12-28");
    const p = trendPoints(history([s]), "fingers_up", "middle", { from: "2026-12-28", to: "2026-12-28" }, TODAY);
    expect(p).toHaveLength(1);
    expect(p[0]!.sizePct).toBeCloseTo(2, 9);
  });

  it("marks an uncertain point (mostly tracking noise), and leaves out a hand that was not measured", () => {
    const s = scan("a", "2026-12-28T08:00:00.000Z", [
      step("a", "pointing", "both", "2026-12-28T08:01:00.000Z", { right: measured(6, 0.002), left: { reason: "low_fps" } }),
    ]);
    s.steps[0]!.result!.hands.right!.result = { ...(s.steps[0]!.result!.hands.right!.result as object), fingers: Object.fromEntries(
      ["thumb", "index", "middle", "ring", "little"].map((f) => [f, { tip: { peakHz: 6, rmsAmplitude: 0.002, jitterRms: 0.003 }, flexion: {} }]),
    ) } as never;
    const p = trendPoints(history([s]), "pointing", "middle", { preset: "all" }, TODAY);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ hand: "right", uncertain: true, sizePct: expect.closeTo(0.2, 9) }); // "at most" bound
  });
});

describe("ratingPoints and milestonesIn", () => {
  it("keep the period's ratings and milestones, oldest first", () => {
    const h = history([dayScan("b", "2026-12-28", 0.03, { rating: 7 }), dayScan("a", "2026-12-26", 0.02, { rating: 3 }), dayScan("old", "2026-11-01", 0.05)], [
      { id: "m2", date: "2026-12-29", type: "visit", name: "", dose: "", note: "" },
      { id: "m1", date: "2026-12-27", type: "injection", name: "Botox", dose: "", note: "" },
      { id: "m0", date: "2026-10-01", type: "other", name: "", dose: "", note: "" },
    ]);
    expect(ratingPoints(h, { preset: "week" }, TODAY).map((r) => r.rating)).toEqual([3, 7]);
    expect(milestonesIn(h, { preset: "week" }, TODAY).map((m) => m.id)).toEqual(["m1", "m2"]);
  });
});

describe("usualRange", () => {
  const pt = (i: number, sizePct: number, over: Partial<TrendPoint> = {}): TrendPoint => ({
    scanId: `s${i}`, at: i, day: "2026-12-01", hand: "right", sizePct, hz: 6, uncertain: false, framingDifferent: false, deviceId: "d", ...over,
  });

  it("is the median and the middle half of the certain points", () => {
    const r = usualRange([1, 2, 3, 4, 5].map((v, i) => pt(i, v)), "right");
    expect(r).toEqual({ hand: "right", n: 5, median: 3, low: 2, high: 4 });
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
  });

  it("needs at least 5 certain, usually framed points on the newest point's device", () => {
    const points = [
      ...[1, 2, 3, 4].map((v, i) => pt(i, v)),
      pt(4, 9, { uncertain: true }),
      pt(5, 9, { framingDifferent: true }),
      pt(6, 9, { deviceId: "other" }),
      pt(7, 9, { hand: "left" }),
      pt(8, 5),
    ];
    expect(usualRange(points, "right")).toEqual({ hand: "right", n: 5, median: 3, low: 2, high: 4 });
    expect(usualRange(points.slice(0, 4), "right")).toEqual({ hand: "right", n: 4, tooFew: true });
    expect(MIN_USUAL).toBe(5);
    expect(usualRange([...points, pt(9, 1, { deviceId: "other" })], "right")).toEqual({ hand: "right", n: 2, tooFew: true }); // the newest is on the other phone, which has 2
  });

  it("works on frequency too", () => {
    expect(usualRange([4, 5, 6, 7, 8].map((v, i) => pt(i, 1, { hz: v })), "right", "hz")).toMatchObject({ median: 6 });
  });
});
