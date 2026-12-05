import { describe, it, expect } from "vitest";
import { chirpByWindow, sine, addNoise, injectJerks, dropFrames, rng } from "./synth";

function crossingRate(t: Float64Array, x: Float64Array, from: number, to: number): number {
  let c = 0;
  let first = NaN;
  let last = NaN;
  for (let i = 1; i < x.length; i++) {
    if (t[i]! < from || t[i]! > to) continue;
    if (x[i - 1]! < 0 && x[i]! >= 0) {
      c++;
      if (Number.isNaN(first)) first = t[i]!;
      last = t[i]!;
    }
  }
  return (c - 1) / (last - first);
}

describe("synth", () => {
  it("chirp follows instantaneous frequency", () => {
    const s = chirpByWindow({ hzPerSecond: (t) => 4 + 0.1 * t, amp: 1, durationS: 12, fps: 200 });
    expect(Math.abs(crossingRate(s.t, s.x, 0, 2) - 4.1)).toBeLessThan(0.1);
    expect(Math.abs(crossingRate(s.t, s.x, 9, 11) - 5.0)).toBeLessThan(0.1);
  });
  it("is deterministic given a seed", () => {
    const a = addNoise(sine({ hz: 5, amp: 1, durationS: 1, fps: 60, jitterS: 0.002, seed: 3 }), 0.1, 7);
    const b = addNoise(sine({ hz: 5, amp: 1, durationS: 1, fps: 60, jitterS: 0.002, seed: 3 }), 0.1, 7);
    expect(Array.from(a.x)).toEqual(Array.from(b.x));
    expect(rng(1)()).toBe(rng(1)());
  });
  it("injects a raised-cosine step and drops frames", () => {
    const s = injectJerks({ t: Float64Array.from({ length: 100 }, (_, i) => i / 100), x: new Float64Array(100) },
      { timesS: [0.5], amp: 2, durationMs: 100 });
    expect(s.x[40]!).toBe(0);
    expect(s.x[55]!).toBeCloseTo(1, 6);
    expect(s.x[80]!).toBe(2);
    const d = dropFrames(s, { fromS: 0.2, toS: 0.4 });
    expect(d.t.length).toBe(80);
  });
  it("jerk step is added to a non-zero base signal", () => {
    const base = sine({ hz: 5, amp: 1, durationS: 2, fps: 100 });
    const j = injectJerks(base, { timesS: [1], amp: 3, durationMs: 100 });
    for (let i = 0; i < base.t.length; i++) {
      const u = base.t[i]! - 1;
      const step = u <= 0 ? 0 : u >= 0.1 ? 3 : 1.5 * (1 - Math.cos((Math.PI * u) / 0.1));
      expect(j.x[i]! - base.x[i]!).toBeCloseTo(step, 9);
    }
    expect(j.x[199]! - base.x[199]!).toBeCloseTo(3, 9);
  });
});
