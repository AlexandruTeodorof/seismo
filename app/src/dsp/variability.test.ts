import { describe, expect, it } from "vitest";
import { chirpByWindow, sine } from "./synth";
import { frequencyVariability } from "./variability";

describe("frequencyVariability", () => {
  it("constant 5 Hz sine has near-zero SD", () => {
    const s = sine({ hz: 5, amp: 1, durationS: 60, fps: 64 });
    const r = frequencyVariability(s.x, 64, [2, 12])!;
    expect(r.sdHz).toBeLessThan(0.05);
    expect(r.windowPeaksHz.length).toBe(57);
  });

  it("alternating 4/6 Hz every 4 s has SD > 0.7", () => {
    const s = chirpByWindow({
      hzPerSecond: (t) => (Math.floor(t / 4) % 2 === 0 ? 4 : 6),
      amp: 1,
      durationS: 60,
      fps: 64,
    });
    const r = frequencyVariability(s.x, 64, [2, 12])!;
    expect(r.sdHz).toBeGreaterThan(0.7);
    expect(r.cv).toBeGreaterThan(0.1);
  });

  it("returns null with fewer than 2 windows", () => {
    expect(frequencyVariability(new Float64Array(300), 64, [2, 12])).toBeNull();
  });
});
