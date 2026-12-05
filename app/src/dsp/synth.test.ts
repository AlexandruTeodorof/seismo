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
});
