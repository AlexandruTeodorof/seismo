import { describe, expect, it } from "vitest";
import { analyzeSession } from "./analyzeSession";
import { Recorder } from "./session";
import { testMeta } from "../test/meta";
import { handXy, openHand } from "../test/hand";

function record(aborted: boolean) {
  const rec = new Recorder(testMeta());
  for (let i = 0; i < 20 * 60; i++) {
    const t = i / 60;
    const p = openHand();
    for (const tip of [4, 8, 12, 16, 20]) p[tip] = [p[tip]![0], p[tip]![1] + 0.01 * Math.sin(2 * Math.PI * 5 * t)];
    rec.push({ tS: t, hands: [{ label: "right", score: 0.9, xy: handXy(p) }] });
  }
  if (aborted) rec.abort("hidden");
  return rec.finish();
}

describe("analyzeSession", () => {
  it("finds 5 Hz on a synthetic right hand", () => {
    const r = analyzeSession(record(false));
    expect(r.left).toBeNull();
    expect(r.right).not.toBeNull();
    expect("reason" in r.right!).toBe(false);
    const m = r.right as Exclude<typeof r.right, null | { reason: string }>;
    expect(Math.abs(m.fingers.middle.tip!.peakHz - 5)).toBeLessThan(0.1);
  });

  it("refuses an aborted session", () => {
    expect(analyzeSession(record(true))).toEqual({ left: null, right: null, aborted: "hidden" });
  });
});
