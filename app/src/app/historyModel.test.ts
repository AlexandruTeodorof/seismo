import { describe, expect, it } from "vitest";
import type { HandResult } from "../capture/analyzeSession";
import type { Pose, StepHand } from "../capture/poses";
import type { HandMetrics } from "../dsp/analyze";
import { FINGERS } from "../dsp/types";
import type { History, Milestone, Series, StepWithResult } from "../store/types";
import { daysSince, fingerNumbers, poseMarks, scanDetail, timeline, type HistoryScan } from "./historyModel";

const tip = (peakHz: number, rmsAmplitude: number, jitterRms: number | null = 0) => ({ peakHz, rmsAmplitude, jitterRms }) as NonNullable<HandMetrics["fingers"]["index"]["tip"]>;
const measured = (hz = 6, size = 0.02): HandMetrics =>
  ({ valid: true, wrist: tip(hz, size / 4), fingers: Object.fromEntries(FINGERS.map((f) => [f, { tip: tip(hz, f === "index" ? size / 10 : size), flexion: {} }])) }) as unknown as HandMetrics;
const FRAME = { size: 0.2, palm: 0.8 };

let n = 0;
function step(scanId: string, pose: Pose, hand: StepHand, at: string, results: Partial<Record<"left" | "right", HandResult>> | null, over: Partial<StepWithResult> = {}): StepWithResult {
  const id = `st${n++}`;
  const s: StepWithResult = { id, scanId, pose, hand, orientation: "portrait", phoneMoved: false, startedAt: at, aborted: null, frameCount: 900, ...over };
  if (results) {
    s.result = { stepId: id, algorithmVersion: "x", hands: Object.fromEntries(Object.entries(results).map(([k, r]) => [k, { result: r, framing: FRAME }])) };
  }
  return s;
}

function scan(id: string, startedAt: string, steps: StepWithResult[], over: Partial<HistoryScan> = {}): HistoryScan {
  return { id, startedAt, utcOffsetMin: 120, deviceId: "d", rating: 4, comment: "", lastMedication: null, durationS: 30, pointing: "together", skipped: [], appVersion: "dev", steps, ...over };
}

const series = (id: string, startedAt: string): Series => ({ id, startedAt, deviceId: "d", note: "", reference: {}, repeatable: null });
const milestone = (id: string, date: string): Milestone => ({ id, date, type: "injection", name: "Botox", dose: "", note: "" });

describe("poseMarks", () => {
  it("marks each pose and hand: measured, not measured, waiting for analysis, skipped, not recorded", () => {
    const a = scan("a", "2026-12-21T08:00:00.000Z", [
      step("a", "fingers_up", "right", "2026-12-21T08:01:00.000Z", { right: measured() }),
      step("a", "fingers_up", "left", "2026-12-21T08:02:00.000Z", { left: { reason: "low_fps" } }),
      step("a", "arm_out", "right", "2026-12-21T08:03:00.000Z", null),
      step("a", "pointing", "both", "2026-12-21T08:05:00.000Z", { right: measured(), left: null }),
    ], { skipped: [{ pose: "rest", hand: "right", at: "2026-12-21T08:04:00.000Z" }] });
    const h: History = { scans: [a], series: [series("s", "2026-12-21T07:00:00.000Z")], milestones: [] };
    expect(poseMarks(a, h).map((p) => `${p.pose}:${p.hands.map((x) => x.mark).join(",")}`)).toEqual([
      "fingers_up:measured,problem",
      "arm_out:pending,none",
      "pointing:measured,problem",
      "rest:skipped,none",
    ]);
  });

  it("uses the latest recording of a pose: a redo replaces the one before", () => {
    const a = scan("a", "2026-12-21T08:00:00.000Z", [
      step("a", "fingers_up", "right", "2026-12-21T08:01:00.000Z", { right: { reason: "invalid_missing" } }),
      step("a", "fingers_up", "right", "2026-12-21T08:09:00.000Z", { right: measured() }),
    ]);
    expect(poseMarks(a, { scans: [a], series: [], milestones: [] })[0]!.hands[0]!.mark).toBe("measured");
  });

  it("marks a hand framed differently from its recent scans, or after 'I moved the phone'", () => {
    const ref = step("a", "fingers_up", "right", "2026-12-21T08:01:00.000Z", { right: measured() });
    const a = scan("a", "2026-12-21T08:00:00.000Z", [ref]);
    const far = step("b", "fingers_up", "right", "2026-12-22T08:01:00.000Z", { right: measured() });
    far.result!.hands.right!.framing = { size: 0.4, palm: 0.8 };
    const moved = step("b", "arm_out", "right", "2026-12-22T08:02:00.000Z", { right: measured() }, { phoneMoved: true });
    const b = scan("b", "2026-12-22T08:00:00.000Z", [far, moved]);
    const h: History = { scans: [b, a], series: [], milestones: [] };
    expect(poseMarks(a, h)[0]!.hands[0]!.mark).toBe("measured");
    expect(poseMarks(b, h).slice(0, 2).map((p) => p.hands[0]!.mark)).toEqual(["framing", "framing"]);
  });
});

describe("timeline", () => {
  it("lists scans and milestones newest first, in local time", () => {
    const a = scan("a", "2026-12-21T08:00:00.000Z", []);
    const b = scan("b", "2026-12-23T23:30:00.000Z", []); // 01:30 on the 24th where it was made (UTC+2)
    const h: History = {
      scans: [b, a],
      series: [series("first", "2026-12-21T07:00:00.000Z"), series("moved", "2026-12-22T12:00:00.000Z")], // not shown
      milestones: [milestone("m", "2026-12-24"), milestone("old", "2026-12-01")],
    };
    const ids = timeline(h).map((x) => (x.kind === "scan" ? x.scan.id : x.milestone.id));
    expect(ids).toEqual(["b", "m", "a", "old"]);
  });
});

describe("scanDetail", () => {
  it("lists every recording in pose order, marks replaced ones, and gives each finger's numbers", () => {
    const first = step("a", "fingers_up", "right", "2026-12-21T08:01:00.000Z", { right: { reason: "invalid_missing" } });
    const redo = step("a", "fingers_up", "right", "2026-12-21T08:09:00.000Z", { right: measured(5.5, 0.03) });
    const left = step("a", "fingers_up", "left", "2026-12-21T08:02:00.000Z", null);
    const both = step("a", "pointing", "both", "2026-12-21T08:05:00.000Z", { right: measured(), left: null });
    const a = scan("a", "2026-12-21T08:00:00.000Z", [both, redo, left, first]);
    const d = scanDetail("a", { scans: [a], series: [], milestones: [] })!;
    expect(d.recordings.map((r) => [r.step.id, r.replaced])).toEqual([[first.id, true], [redo.id, false], [left.id, false], [both.id, false]]);
    expect(d.recordings[1]!.hands[0]!.fingers).toEqual([
      { finger: "thumb", hz: 5.5, sizePct: expect.closeTo(3, 9), lessCertain: false, uncertain: null },
      { finger: "index", hz: 5.5, sizePct: expect.closeTo(0.3, 9), lessCertain: false, uncertain: null },
      { finger: "middle", hz: 5.5, sizePct: expect.closeTo(3, 9), lessCertain: false, uncertain: null },
      { finger: "ring", hz: 5.5, sizePct: expect.closeTo(3, 9), lessCertain: false, uncertain: null },
      { finger: "little", hz: 5.5, sizePct: expect.closeTo(3, 9), lessCertain: false, uncertain: null },
      { finger: "wrist", hz: 5.5, sizePct: expect.closeTo(0.75, 9), lessCertain: false, uncertain: null },
    ]);
    // fingers pointing often hides the thumb: its numbers are labelled less certain
    expect(d.recordings[3]!.hands[0]!.fingers!.map((f) => f.lessCertain)).toEqual([true, false, false, false, false, false]);
    expect(d.recordings[2]!.hands[0]).toMatchObject({ mark: "pending", result: undefined, fingers: null });
    expect(d.recordings[3]!.hands.map((x) => [x.hand, x.mark, x.result === null])).toEqual([["right", "measured", false], ["left", "problem", true]]);
    expect(scanDetail("nope", { scans: [a], series: [], milestones: [] })).toBeNull();
  });

  it("has no numbers for a hand that was not measured", () => {
    // tracking jitter is taken out (squares add): 5% with 3% jitter is 4%; mostly jitter, or jitter unknown: uncertain
    const withJitter = (rms: number, jitter: number | null) =>
      fingerNumbers({ valid: true, wrist: tip(6, rms, jitter), fingers: Object.fromEntries(FINGERS.map((f) => [f, { tip: tip(6, rms, jitter), flexion: {} }])) } as unknown as HandMetrics)![0]!;
    expect(withJitter(0.05, 0.03)).toMatchObject({ sizePct: expect.closeTo(4, 9), uncertain: null });
    // mostly jitter: the size with jitter still in, an upper bound, never a clamped 0
    expect(withJitter(0.002, 0.003)).toMatchObject({ sizePct: expect.closeTo(0.2, 9), uncertain: "small" });
    // jitter not measurable (slow camera): its own reason, not "too small"
    expect(withJitter(0.05, null)).toMatchObject({ sizePct: expect.closeTo(5, 9), uncertain: "noise_unknown" });
    expect(fingerNumbers({ reason: "too_short" })).toBeNull();
    expect(fingerNumbers(null)).toBeNull();
  });
});

describe("daysSince", () => {
  it("counts whole days, and null when never", () => {
    const now = new Date("2026-12-31T12:00:00.000Z");
    expect(daysSince(null, now)).toBeNull();
    expect(daysSince("2026-12-31T01:00:00.000Z", now)).toBe(0);
    expect(daysSince("2026-12-23T11:00:00.000Z", now)).toBe(8);
  });
});
