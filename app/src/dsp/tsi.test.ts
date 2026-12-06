import { describe, expect, it } from "vitest";
import { chirpByWindow, rng, sine } from "./synth";
import { tremorStabilityIndex } from "./tsi";

describe("tremorStabilityIndex", () => {
  it("constant 5 Hz sine has TSI < 0.05", () => {
    const s = sine({ hz: 5, amp: 1, durationS: 60, fps: 64 });
    expect(tremorStabilityIndex(s.x, 64)!).toBeLessThan(0.05);
  });

  it("per-cycle frequency ~ N(5, 0.5^2) has TSI > 0.5", () => {
    const r = rng(7);
    const freqs: number[] = [];
    const starts: number[] = [];
    let t = 0;
    while (t < 60) {
      const u = 1 - r();
      const v = r();
      const f = Math.max(2.5, 5 + 0.5 * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v));
      starts.push(t);
      freqs.push(f);
      t += 1 / f;
    }
    const s = chirpByWindow({
      hzPerSecond: (tt) => {
        let i = starts.length - 1;
        while (i > 0 && starts[i]! > tt) i--;
        return freqs[i]!;
      },
      amp: 1,
      durationS: 60,
      fps: 64,
    });
    expect(tremorStabilityIndex(s.x, 64)!).toBeGreaterThan(0.5);
  });

  it("returns null with fewer than 10 cycles", () => {
    const s = sine({ hz: 5, amp: 1, durationS: 1.5, fps: 64 });
    expect(tremorStabilityIndex(s.x, 64)).toBeNull();
  });
});
