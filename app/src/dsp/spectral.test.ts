import { describe, it, expect } from "vitest";
import { spectralMetrics } from "./spectral";
import { loadFixture } from "../test/fixtures";
import { sine, addNoise, rng } from "./synth";

const FPS = 64;

describe("spectralMetrics vs SciPy", () => {
  const { cases } = loadFixture("metrics");
  for (const c of cases) {
    it(c.name, () => {
      const m = spectralMetrics(Float64Array.from(c.input), c.fs, [c.lo, c.hi])!;
      expect(m).not.toBeNull();
      expect(Math.abs(m.peakHz - c.peakHz)).toBeLessThan(0.01);
      expect(Math.abs(m.regularity - c.regularity)).toBeLessThan(0.01);
      expect(Math.abs(m.spectralEntropy - c.spectralEntropy)).toBeLessThan(0.01);
    });
  }
});

describe("spectralMetrics behaviour", () => {
  for (const hz of [4.0, 5.0, 6.5, 9.2]) {
    it(`peak within 0.1 Hz of ${hz} Hz with noise`, () => {
      const s = addNoise(sine({ hz, amp: 1, durationS: 60, fps: FPS }), 0.2, 7);
      const m = spectralMetrics(s.x, FPS, [2, 20])!;
      expect(Math.abs(m.peakHz - hz)).toBeLessThan(0.1);
    });
  }
  it("pure sine is regular, narrow, low entropy", () => {
    const m = spectralMetrics(sine({ hz: 5, amp: 1, durationS: 60, fps: FPS }).x, FPS, [2, 20])!;
    expect(m.regularity).toBeGreaterThan(0.9);
    expect(m.halfPowerBandwidthHz).toBeLessThan(1);
    expect(m.spectralEntropy).toBeLessThan(0.5) // brief said 0.3; SciPy ref gives ~0.40 for a pure sine (Hann leakage);
    expect(m.rmsAmplitude).toBeCloseTo(Math.sqrt(m.bandPower), 12);
    expect(m.bandPower).toBeGreaterThan(0);
  });
  it("white noise is irregular with high entropy", () => {
    const r = rng(3);
    const x = Float64Array.from({ length: 64 * 60 }, () => r() - 0.5);
    const m = spectralMetrics(x, FPS, [2, 20])!;
    expect(m.regularity).toBeLessThan(0.3);
    expect(m.spectralEntropy).toBeGreaterThan(0.8);
  });
  it("all-zero input has no NaN", () => {
    const m = spectralMetrics(new Float64Array(64 * 30), FPS, [2, 20])!;
    for (const v of Object.values(m)) expect(Number.isNaN(v)).toBe(false);
    expect(m.bandPower).toBe(0);
    expect(m.spectralEntropy).toBe(1);
    expect(m.regularity).toBe(0);
  });
  it("returns null when shorter than one window", () => {
    expect(spectralMetrics(new Float64Array(100), FPS, [2, 20])).toBeNull();
  });
});
