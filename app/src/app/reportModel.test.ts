import { describe, expect, it } from "vitest";
import type { History, Milestone } from "../store/types";
import { measured, scan, step } from "../test/history";
import { reportModel, summarize } from "./reportModel";
import type { TrendPoint } from "./trendModel";

const TODAY = "2026-12-30";
const dayScan = (id: string, day: string, size: number, over: Partial<NonNullable<Parameters<typeof scan>[3]>> = {}) =>
  scan(id, `${day}T08:00:00.000Z`, [
    step(id, "fingers_up", "right", `${day}T08:01:00.000Z`, { right: measured(6, size) }),
    step(id, "fingers_up", "left", `${day}T08:02:00.000Z`, { left: measured(5, 0.01) }),
  ], over);
const ms: Milestone = { id: "m", date: "2026-12-20", type: "injection", name: "Botox", dose: "50 U", note: "" };

describe("summarize", () => {
  const pt = (sizePct: number, hz: number, over: Partial<TrendPoint> = {}): TrendPoint => ({
    scanId: "s", at: 0, day: "d", hand: "right", sizePct, hz, uncertain: false, framingDifferent: false, deviceId: "d", ...over,
  });
  it("gives frequency median and range, movement median and middle half, from certain points only", () => {
    const s = summarize([pt(1, 5), pt(2, 6), pt(3, 7), pt(4, 6), pt(5, 6), pt(99, 99, { uncertain: true }), pt(99, 99, { framingDifferent: true }), pt(9, 9, { hand: "left" })], "right");
    expect(s).toEqual({ n: 5, leftOut: 2, hz: { median: 6, min: 5, max: 7 }, size: { median: 3, low: 2, high: 4 } });
    expect(summarize([], "left")).toEqual({ n: 0, leftOut: 0, hz: null, size: null });
  });
});

describe("reportModel", () => {
  const h: History = {
    scans: [
      dayScan("a", "2026-12-10", 0.03, { comment: "Slept badly" }),
      dayScan("b", "2026-12-15", 0.04),
      dayScan("c", "2026-12-20", 0.02, { deviceId: "other" }),
      dayScan("d", "2026-12-25", 0.01),
      dayScan("old", "2026-10-01", 0.09),
    ],
    series: [],
    milestones: [ms, { ...ms, id: "old", date: "2026-09-01" }],
  };

  it("covers the period: counts, days, phones, milestones and comments", () => {
    const m = reportModel(h, { preset: "month" }, null, TODAY);
    expect(m).toMatchObject({ days: { from: "2026-12-10", to: "2026-12-25" }, scans: 4, scanDays: 4, devices: 2, compare: null });
    expect(m.milestones.map((x) => x.id)).toEqual(["m"]);
    expect(m.comments).toEqual([{ day: "2026-12-10", text: "Slept badly" }]);
    expect(m.sets).toHaveLength(1);
    const middle = m.sets[0]!.tables[0]!.rows.find((r) => r.part === "middle")!;
    expect(m.sets[0]!.tables[0]!.pose).toBe("fingers_up");
    expect(middle.hands.right).toMatchObject({ n: 4, size: { median: expect.closeTo(2.5, 9) } });
    expect(m.sets[0]!.tables.map((t) => t.rows.length)).toEqual([6, 6, 6, 6]); // every part, thumb to wrist
  });

  it("splits at a milestone: before = the days before it, after = from its day on, inside the period", () => {
    const m = reportModel(h, { preset: "month" }, ms, TODAY);
    expect(m.sets.map((s) => [s.label, s.days.from, s.days.to, s.scans])).toEqual([
      ["before", "2026-12-01", "2026-12-19", 2],
      ["after", "2026-12-20", "2026-12-30", 2],
    ]);
    const right = (i: number) => m.sets[i]!.tables[0]!.rows.find((r) => r.part === "middle")!.hands.right;
    expect(right(0).size!.median).toBeCloseTo(3.5, 9);
    expect(right(1).size!.median).toBeCloseTo(1.5, 9);
  });

  it("never borrows scans from outside the period when the milestone is outside it", () => {
    const m = reportModel(h, { preset: "month" }, { ...ms, id: "old", date: "2026-09-01" }, TODAY);
    expect(m.sets.map((s) => s.scans)).toEqual([0, 4]);
    const before = m.sets[0]!.tables[0]!.rows.find((r) => r.part === "middle")!.hands.right;
    expect(before).toMatchObject({ n: 0, size: null }); // the old scan of October stays out
  });

  it("counts a recording left out once per pose, not once per finger", () => {
    const one: History = { ...h, scans: [dayScan("u", "2026-12-28", 0.03, { deviceId: "x" }), dayScan("v", "2026-12-29", 0.03)] };
    const moved = { ...one, scans: one.scans.map((s) => (s.id === "v" ? { ...s, steps: s.steps.map((st) => (st.hand === "right" ? { ...st, phoneMoved: true } : st)) } : s)) };
    expect(reportModel(moved, { preset: "week" }, null, TODAY).sets[0]!.tables[0]!.leftOut).toBe(1);
  });

  it("has no days when the period has no scans", () => {
    expect(reportModel(h, { from: "2027-01-01", to: "2027-01-31" }, null, TODAY)).toMatchObject({ days: null, scans: 0 });
  });
});
