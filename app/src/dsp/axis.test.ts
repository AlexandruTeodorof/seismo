import { describe, expect, it } from "vitest";
import { alongTremorAxis, principalAxis, project } from "./axis";
import { ANALYSIS_FS } from "./types";
import { loadFixture } from "../test/fixtures";

const fs = ANALYSIS_FS;
const n = 30 * fs;
const rms = (v: Float64Array) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length);

describe("principalAxis and project", () => {
  it("finds the direction of a line of points and measures along it, mean removed", () => {
    const a = Math.PI / 3;
    const x = new Float64Array(100), y = new Float64Array(100);
    for (let i = 0; i < 100; i++) {
      x[i] = 2 + (i - 50) * Math.cos(a);
      y[i] = 1 + (i - 50) * Math.sin(a);
    }
    const [ux, uy] = principalAxis({ x, y });
    expect(Math.abs(ux * Math.cos(a) + uy * Math.sin(a))).toBeCloseTo(1, 9);
    const p = project({ x, y }, [ux, uy]);
    expect(Math.abs(p[0]!)).toBeCloseTo(49.5, 6); // i - 50 with the mean (-0.5) removed
  });
});

describe("alongTremorAxis", () => {
  it("follows the tremor, not a larger slow drift going another way", () => {
    // 6 Hz tremor of 0.01 along y; slow 0.3 Hz drift of 0.1 along x (ten times larger)
    const x = new Float64Array(n), y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      x[i] = 0.1 * Math.sin(2 * Math.PI * 0.3 * t);
      y[i] = 0.01 * Math.sin(2 * Math.PI * 6 * t);
    }
    // the old way: the axis of the raw points is the drift's, and the tremor all but disappears
    const old = project({ x, y }, principalAxis({ x, y }));
    const tremorInOld = Math.abs(principalAxis({ x, y })[1]);
    expect(tremorInOld).toBeLessThan(0.05);
    // the fix: the axis of the band-passed points is the tremor's, so the result is y (sign aside)
    const fixed = alongTremorAxis({ x, y }, [2, 20], fs);
    const sign = Math.sign(fixed.reduce((s, v, i) => s + v * y[i]!, 0));
    const off = fixed.map((v, i) => v - sign * y[i]!);
    expect(rms(off)).toBeLessThan(0.01 * rms(y));
    expect(rms(old)).toBeGreaterThan(5 * rms(fixed)); // the old signal was mostly the drift
  });
});

describe("alongTremorAxis vs SciPy", () => {
  const { cases } = loadFixture("axis");
  for (const c of cases) {
    it(c.name, () => {
      const out = alongTremorAxis({ x: Float64Array.from(c.x), y: Float64Array.from(c.y) }, [c.lo, c.hi], c.fs);
      const ref = Float64Array.from(c.output);
      const sign = Math.sign(out.reduce((s, v, i) => s + v * ref[i]!, 0)); // an axis has no sign
      const off = out.map((v, i) => v - sign * ref[i]!);
      expect(rms(off)).toBeLessThan(1e-6 * rms(ref) + 1e-12);
    });
  }
});
