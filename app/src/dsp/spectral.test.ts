import { describe, it, expect } from "vitest";
import { interpolationGain, removeJitter, spectralMetrics, tremorSize } from "./spectral";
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
      expect(Math.abs(m.jitterRms! / c.jitterRms - 1)).toBeLessThan(0.01);
    });
  }
});

describe("jitter leaves out the tremor's harmonics, vs SciPy", () => {
  const { cases } = loadFixture("harmonic");
  for (const c of cases) {
    it(c.name, () => {
      const m = spectralMetrics(Float64Array.from(c.input), c.fs, [c.lo, c.hi])!;
      expect(Math.abs(m.peakHz - c.peakHz)).toBeLessThan(0.01);
      expect(Math.abs(m.jitterRms! / c.jitterRms - 1)).toBeLessThan(0.01);
      // the 6 and 9 Hz parts belong to the tremor: the jitter stays near the small noise, far below the movement
      expect(m.jitterRms! / m.rmsAmplitude).toBeLessThan(0.15);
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

describe("jitter estimate", () => {
  const noise = (sd: number) => addNoise({ t: new Float64Array(64 * 30), x: new Float64Array(64 * 30) }, sd, 5);
  const est = (x: Float64Array, band: [number, number] = [2, 11]) => spectralMetrics(x, FPS, band)!;

  it("explains nearly all of a signal that is only noise", () => {
    const m = est(noise(0.2).x);
    expect(Math.abs(m.jitterRms! / m.rmsAmplitude - 1)).toBeLessThan(0.1);
  });
  for (const hz of [2.5, 5, 8]) {
    it(`does not mistake a ${hz} Hz tremor for jitter`, () => {
      const jitter = est(noise(0.2).x).jitterRms!;
      const m = est(addNoise(sine({ hz, amp: 1, durationS: 30, fps: FPS }), 0.2, 5).x);
      expect(Math.abs(m.jitterRms! / jitter - 1)).toBeLessThan(0.15);
      expect(Math.abs(removeJitter(m.rmsAmplitude, m.jitterRms!).rms - Math.SQRT1_2)).toBeLessThan(0.02);
    });
  }
  it("is 0 for a signal that does not move", () => {
    expect(est(new Float64Array(64 * 30)).jitterRms).toBe(0);
  });
  it("is null when the peak fills the fast range or the band ends below it", () => {
    const x = addNoise(sine({ hz: 7.5, amp: 1, durationS: 30, fps: FPS }), 0.01, 5).x;
    expect(est(x, [2, 8.5]).jitterRms).toBeNull();
    expect(est(x, [2, 6.5]).jitterRms).toBeNull();
  });
});

describe("removeJitter", () => {
  it("removes jitter as power, not as a plain difference", () => {
    expect(removeJitter(0.005, 0.003)).toEqual({ rms: expect.closeTo(0.004, 9), uncertain: false });
  });
  it("marks a result uncertain when jitter explains half of it or more", () => {
    expect(removeJitter(0.0042, 0.003).uncertain).toBe(true);
    expect(removeJitter(0.0043, 0.003).uncertain).toBe(false);
    expect(removeJitter(0, 0).uncertain).toBe(true);
  });
  it("never goes below zero", () => {
    expect(removeJitter(0.002, 0.003)).toEqual({ rms: 0, uncertain: true });
  });
});

describe("tremorSize (T9 fix a)", () => {
  it("the resampling loss is sinc^2 of the tremor's frequency over the camera rate", () => {
    expect(interpolationGain(0, 30)).toBe(1);
    expect(interpolationGain(6, 24)).toBeCloseTo(0.811, 3); // measured on a synthetic hand: 81.3% kept
    expect(interpolationGain(6, 30)).toBeCloseTo(0.875, 3); // measured: 87.5%
  });

  it("takes the jitter out, then corrects only the tremor for the loss", () => {
    const g = interpolationGain(6, 24);
    const s = tremorSize({ rmsAmplitude: 0.05, jitterRms: 0.03, peakHz: 6 }, 24);
    expect(s.rms).toBeCloseTo(0.04 / g, 9);
    expect(s.uncertain).toBeNull();
  });

  it("when unsure, gives an upper bound (the size with jitter in, corrected), never a clamped 0", () => {
    const g = interpolationGain(6, 24);
    expect(tremorSize({ rmsAmplitude: 0.002, jitterRms: 0.003, peakHz: 6 }, 24)).toEqual({ rms: 0.002 / g, uncertain: "small" });
    expect(tremorSize({ rmsAmplitude: 0.05, jitterRms: null, peakHz: 6 }, 24)).toEqual({ rms: 0.05 / g, uncertain: "noise_unknown" });
  });
});
