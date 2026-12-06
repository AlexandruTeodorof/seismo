import { describe, it, expect } from "vitest";
import { fft } from "./fft";
import { hann, welchPsd, welchCsd } from "./welch";
import { loadFixture } from "../test/fixtures";

describe("fft", () => {
  it("impulse gives all ones", () => {
    const re = new Float64Array(8);
    const im = new Float64Array(8);
    re[0] = 1;
    fft(re, im);
    for (let k = 0; k < 8; k++) {
      expect(re[k]).toBeCloseTo(1, 12);
      expect(im[k]).toBeCloseTo(0, 12);
    }
  });
  it("cosine at bin 10 of 256 has magnitude 128 at bins 10 and 246", () => {
    const n = 256;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * 10 * i) / n);
    fft(re, im);
    for (let k = 0; k < n; k++) {
      const mag = Math.hypot(re[k]!, im[k]!);
      expect(mag).toBeCloseTo(k === 10 || k === 246 ? 128 : 0, 9);
    }
  });
  it("throws on non power-of-two length", () => {
    expect(() => fft(new Float64Array(6), new Float64Array(6))).toThrow();
  });
});

describe("welch", () => {
  it("hann is periodic", () => {
    const w = hann(4);
    expect(Array.from(w)).toEqual([0, 0.5, 1, 0.5].map((v) => expect.closeTo(v, 12)));
  });
  it("matches scipy fixtures", () => {
    const cases = loadFixture("welch").cases ?? loadFixture("welch");
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases) {
      const r = welchPsd(Float64Array.from(c.input), c.fs, {
        nperseg: 4 * c.fs,
        noverlap: 2 * c.fs,
        nfft: c.nfft,
      });
      expect(r.f.length).toBe(c.f.length);
      expect(r.p.length).toBe(c.p.length);
      let pmax = 0;
      for (const v of c.p as number[]) pmax = Math.max(pmax, Math.abs(v));
      for (let k = 0; k < c.f.length; k++) {
        expect(Math.abs(r.f[k]! - c.f[k])).toBeLessThan(1e-12);
        expect(Math.abs(r.p[k]! - c.p[k])).toBeLessThanOrEqual(1e-9 * pmax);
      }
    }
  });
  it("defaults and short input", () => {
    expect(welchPsd(new Float64Array(10), 64).f.length).toBe(0);
    const x = Float64Array.from({ length: 512 }, (_, i) => Math.sin(i));
    expect(welchPsd(x, 64).f.length).toBe(129);
  });
  it("rejects noverlap >= nperseg and nperseg > nfft", () => {
    const x = new Float64Array(512);
    expect(() => welchPsd(x, 64, { nperseg: 256, noverlap: 256 })).toThrow(RangeError);
    expect(() => welchCsd(x, x, 64, { nperseg: 256, noverlap: 300 })).toThrow(RangeError);
    expect(() => welchPsd(x, 64, { nperseg: 256, noverlap: 128, nfft: 128 })).toThrow(RangeError);
  });
  it("csd of x with itself equals psd with zero imaginary part", () => {
    const x = Float64Array.from({ length: 600 }, (_, i) => Math.sin(i * 0.3) + Math.cos(i * 1.1));
    const o = { nperseg: 256, noverlap: 128, nfft: 1024 };
    const p = welchPsd(x, 64, o);
    const c = welchCsd(x, x, 64, o);
    for (let k = 0; k < p.p.length; k++) {
      expect(c.pxy.re[k]).toBeCloseTo(p.p[k]!, 12);
      expect(c.pxy.im[k]).toBeCloseTo(0, 12);
    }
  });
});
