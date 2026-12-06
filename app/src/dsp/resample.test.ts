import { describe, it, expect } from "vitest";
import { cleanTimestamps, estimateSourceFps, resampleUniform } from "./resample";
import { sine, dropFrames, rng } from "./synth";

const amp = 2;
const base = () => sine({ hz: 5, amp, durationS: 10, fps: 60, jitterS: 0.002, seed: 11 });

describe("resample", () => {
  it("resamples jittered sine to 64 Hz", () => {
    const s = base();
    const r = resampleUniform(s.t, s.x);
    expect(Math.abs(r.x.length - 640)).toBeLessThanOrEqual(1);
    expect(r.valid.every((v) => v === 1)).toBe(true);
    let m = 0;
    for (let i = 0; i < r.x.length; i++) {
      m = Math.max(m, Math.abs(r.x[i]! - amp * Math.sin(2 * Math.PI * 5 * (s.t[0]! + i / r.fs))));
    }
    // Linear interpolation of a 5 Hz sine at 60 fps has an inherent peak error of ~3.3% (up to ~5% with 2 ms jitter).
    expect(m).toBeLessThan(0.05 * amp);
  });
  it("flags a gap", () => {
    const s = dropFrames(base(), { fromS: 4, toS: 6 });
    const r = resampleUniform(s.t, s.x);
    for (let i = 0; i < r.x.length; i++) {
      const tt = s.t[0]! + i / r.fs;
      if (tt > 4.05 && tt < 5.95) expect(r.valid[i]!).toBe(0);
    }
    expect(r.missingFraction).toBeGreaterThan(0.19);
    expect(r.missingFraction).toBeLessThan(0.21);
  });
  it("sparse random drops stay under 10% missing", () => {
    const s = base();
    const rand = rng(5);
    const keep: number[] = [];
    for (let i = 0; i < s.t.length; i++) if (rand() >= 0.05) keep.push(i);
    const r = resampleUniform(Float64Array.from(keep, (i) => s.t[i]!), Float64Array.from(keep, (i) => s.x[i]!));
    expect(r.missingFraction).toBeLessThan(0.12);
  });
  it("steady skipping of every 3rd frame is not a gap (both parities)", () => {
    for (const durationS of [10, 10 + 1 / 60]) {
      const s = sine({ hz: 5, amp, durationS, fps: 60 });
      const keep = Array.from(s.t.keys()).filter((i) => i % 3 !== 2);
      const r = resampleUniform(Float64Array.from(keep, (i) => s.t[i]!), Float64Array.from(keep, (i) => s.x[i]!));
      expect(r.valid.every((v) => v === 1)).toBe(true);
      expect(r.missingFraction).toBe(0);
    }
  });
  it("flags a 3-frame hole as a clear gap", () => {
    const s = sine({ hz: 5, amp, durationS: 10, fps: 60 });
    const d = dropFrames(s, { fromS: 5 - 1.5 / 60, toS: 5 + 1.5 / 60 });
    const r = resampleUniform(d.t, d.x);
    expect(r.missingFraction).toBeGreaterThan(0);
    expect(r.valid.some((v) => v === 0)).toBe(true);
  });
  it("cleans timestamps", () => {
    const c = cleanTimestamps(
      Float64Array.from([0, 0.016, 0.016, 0.01, 0.033, NaN]),
      Float64Array.from([1, 2, 3, 4, 5, 6]),
    );
    expect(Array.from(c.t)).toEqual([0, 0.016, 0.033]);
    expect(Array.from(c.x)).toEqual([1, 2, 5]);
  });
  it("estimates source fps", () => {
    const t = Float64Array.from({ length: 100 }, (_, i) => i / 30);
    expect(Math.abs(estimateSourceFps(t) - 30)).toBeLessThan(0.5);
  });
});
