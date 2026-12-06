import { describe, it, expect } from "vitest";
import { butterBandpass, butterLowpass, sosFreqResponse, tremorBand } from "./butter";
import { sosFiltfilt } from "./filtfilt";
import { loadFixture } from "../test/fixtures";

const rms = (x: ArrayLike<number>, from = 0, to = x.length): number => {
  let s = 0;
  for (let i = from; i < to; i++) s += x[i]! * x[i]!;
  return Math.sqrt(s / (to - from));
};

describe("butterBandpass", () => {
  const sos = butterBandpass(4, 2, 20, 64);
  it("has 4 sections with a0 = 1", () => {
    expect(sos.sections).toHaveLength(4);
    for (const s of sos.sections) expect(s[3]).toBe(1);
  });
  it("is -3 dB at the edges", () => {
    expect(Math.abs(sosFreqResponse(sos, 2, 64) - Math.SQRT1_2)).toBeLessThan(0.01);
    expect(Math.abs(sosFreqResponse(sos, 20, 64) - Math.SQRT1_2)).toBeLessThan(0.01);
  });
  it("passes 8 Hz and rejects 0.5 Hz and 28 Hz", () => {
    expect(sosFreqResponse(sos, 8, 64)).toBeGreaterThan(0.99);
    expect(sosFreqResponse(sos, 0.5, 64)).toBeLessThan(0.05);
    expect(sosFreqResponse(sos, 28, 64)).toBeLessThan(0.05);
  });
});

describe("butterLowpass", () => {
  const sos = butterLowpass(4, 1, 64);
  it("has 2 sections", () => expect(sos.sections).toHaveLength(2));
  it("is -3 dB at the cutoff and rejects 5 Hz", () => {
    expect(Math.abs(sosFreqResponse(sos, 1, 64) - Math.SQRT1_2)).toBeLessThan(0.01);
    expect(sosFreqResponse(sos, 5, 64)).toBeLessThan(0.01);
  });
});

describe("band edge validation", () => {
  it("rejects hi = fs/2", () => expect(() => butterBandpass(4, 2, 32, 64)).toThrow(RangeError));
  it("rejects lo >= hi", () => {
    expect(() => butterBandpass(4, 10, 10, 64)).toThrow(RangeError);
    expect(() => butterBandpass(4, 12, 10, 64)).toThrow(RangeError);
  });
  it("rejects cutoff >= fs/2", () => {
    expect(() => butterLowpass(4, 32, 64)).toThrow(RangeError);
    expect(() => butterLowpass(4, 40, 64)).toThrow(RangeError);
  });
  it("rejects the degenerate tremorBand(4)", () => {
    const [lo, hi] = tremorBand(4);
    expect(() => butterBandpass(4, lo, hi, 64)).toThrow(RangeError);
  });
});

describe("sosFiltfilt vs SciPy", () => {
  const { cases } = loadFixture("filter");
  for (const c of cases) {
    it(c.name, () => {
      const sos = c.kind === "low" ? butterLowpass(4, c.hi, c.fs) : butterBandpass(4, c.lo, c.hi, c.fs);
      const x = Float64Array.from(c.input as number[]);
      const y = sosFiltfilt(sos, x);
      const ref = c.output as number[];
      expect(y).toHaveLength(ref.length);
      const tol = 1e-6 * rms(x);
      const from = 2 * c.fs;
      const to = x.length - 2 * c.fs;
      let maxErr = 0;
      for (let i = from; i < to; i++) maxErr = Math.max(maxErr, Math.abs(y[i]! - ref[i]!));
      expect(maxErr).toBeLessThan(tol);
    });
  }
});

describe("tremorBand", () => {
  it("caps the upper edge at 0.45 x source fps", () => {
    expect(tremorBand(30)).toEqual([2, 13.5]);
    expect(tremorBand(60)).toEqual([2, 20]);
  });
  it("keeps a 5 Hz sine at a 24 fps source", () => {
    const [lo, hi] = tremorBand(24);
    const fs = 64;
    const x = new Float64Array(fs * 30);
    for (let i = 0; i < x.length; i++) x[i] = Math.sin((2 * Math.PI * 5 * i) / fs);
    const y = sosFiltfilt(butterBandpass(4, lo, hi, fs), x);
    for (const v of y) expect(Number.isFinite(v)).toBe(true);
    const from = 2 * fs;
    const to = x.length - 2 * fs;
    expect(rms(y, from, to)).toBeGreaterThanOrEqual(0.95 * rms(x, from, to));
  });
});
