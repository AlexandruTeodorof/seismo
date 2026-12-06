import { describe, expect, it } from "vitest";
import { DetectClock, NOMINAL_FRAME_MS } from "./detectClock";

describe("DetectClock", () => {
  it("follows tS in ms while it advances", () => {
    const c = new DetectClock();
    expect([0, 0.033, 0.0667, 0.1].map((t) => c.ms(t))).toEqual([0, 33, 67, 100]);
  });

  it("is strictly increasing on repeated timestamps", () => {
    const c = new DetectClock();
    expect([1, 1, 1].map((t) => c.ms(t))).toEqual([1000, 1001, 1002]);
  });

  it("advances by one nominal frame when tS goes back (pipeline reset), then follows the new deltas", () => {
    const c = new DetectClock();
    c.ms(0);
    c.ms(5); // 5000
    expect(c.ms(0)).toBe(5000 + NOMINAL_FRAME_MS);
    expect(c.ms(0.033)).toBe(5000 + NOMINAL_FRAME_MS + 33);
    expect(c.ms(0.066)).toBe(5000 + NOMINAL_FRAME_MS + 66);
  });

  it("does not creep: deltas after a reset match the frame spacing, not 1 ms", () => {
    const c = new DetectClock();
    for (let i = 0; i <= 300; i++) c.ms(i / 30); // 10 s
    const after = [0, 1 / 30, 2 / 30, 3 / 30].map((t) => c.ms(t));
    expect(after[1]! - after[0]!).toBe(33);
    expect(after[3]! - after[2]!).toBe(33);
  });
});
