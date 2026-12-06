import { describe, it, expect } from "vitest";
import { coherenceAt } from "./coherence";
import { loadFixture } from "../test/fixtures";
import { sine, addNoise } from "./synth";

const FPS = 64;

describe("coherenceAt vs SciPy", () => {
  const { cases } = loadFixture("metrics");
  const withCoherence = cases.filter((k: any) => k.coherence !== undefined);
  it("fixture has coherence cases", () => {
    expect(withCoherence.length).toBeGreaterThan(0);
  });
  for (const c of withCoherence) {
    it(c.name, () => {
      // fixture evaluated at the bin nearest the signal's measured peakHz
      const v = coherenceAt(Float64Array.from(c.input), Float64Array.from(c.coherenceWith), c.fs, c.peakHz);
      expect(v).not.toBeNull();
      expect(Math.abs(v! - c.coherence)).toBeLessThan(0.01);
    });
  }
});

describe("coherenceAt behaviour", () => {
  it("shared 5 Hz sine with independent noise is highly coherent", () => {
    const a = addNoise(sine({ hz: 5, amp: 1, durationS: 60, fps: FPS }), 0.3, 1);
    const b = addNoise(sine({ hz: 5, amp: 1, durationS: 60, fps: FPS }), 0.3, 2);
    expect(coherenceAt(a.x, b.x, FPS, 5)!).toBeGreaterThan(0.9);
  });
  it("independent noise is incoherent", () => {
    const zero = sine({ hz: 5, amp: 0, durationS: 60, fps: FPS });
    const a = addNoise(zero, 1, 3);
    const b = addNoise(zero, 1, 4);
    expect(coherenceAt(a.x, b.x, FPS, 5)!).toBeLessThan(0.3);
  });
  it("returns null when shorter than a window, mismatched, or zero power", () => {
    const s = new Float64Array(100).fill(1);
    expect(coherenceAt(s, s, FPS, 5)).toBeNull();
    expect(coherenceAt(new Float64Array(512), new Float64Array(300), FPS, 5)).toBeNull();
    expect(coherenceAt(new Float64Array(512), new Float64Array(512), FPS, 5)).toBeNull();
  });
});
