import type { Sos } from "./types";

// Tiny private complex arithmetic.
interface C {
  re: number;
  im: number;
}
const c = (re: number, im = 0): C => ({ re, im });
const add = (a: C, b: C): C => c(a.re + b.re, a.im + b.im);
const sub = (a: C, b: C): C => c(a.re - b.re, a.im - b.im);
const mul = (a: C, b: C): C => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const scale = (a: C, k: number): C => c(a.re * k, a.im * k);
const div = (a: C, b: C): C => {
  const d = b.re * b.re + b.im * b.im;
  return c((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
};
const sqrt = (a: C): C => {
  const r = Math.hypot(a.re, a.im);
  const re = Math.sqrt((r + a.re) / 2);
  const im = Math.sqrt(Math.max(0, (r - a.re) / 2));
  return c(re, a.im < 0 ? -im : im);
};
const abs = (a: C): number => Math.hypot(a.re, a.im);

/** Analog Butterworth prototype poles, cutoff 1 rad/s. */
function prototypePoles(order: number): C[] {
  const poles: C[] = [];
  for (let k = 1; k <= order; k++) {
    const theta = (Math.PI * (2 * k + order - 1)) / (2 * order);
    poles.push(c(Math.cos(theta), Math.sin(theta)));
  }
  return poles;
}

const prewarp = (f: number, fs: number): number => 2 * fs * Math.tan((Math.PI * f) / fs);

/** Bilinear transform of one analog root: z = (2fs + s) / (2fs - s). */
const bilinear = (s: C, fs: number): C => div(add(c(2 * fs), s), sub(c(2 * fs), s));

const TOL = 1e-12;

/**
 * Group digital poles into conjugate pairs and real zeros (all at +1 or -1) into
 * sections; normalise the overall gain to 1 at `refHz`.
 */
function toSos(poles: C[], zeros: number[], refHz: number, fs: number): Sos {
  const upper = poles.filter((p) => p.im > TOL);
  const real = poles.filter((p) => Math.abs(p.im) <= TOL).map((p) => p.re);
  const z = zeros.slice();
  const sections: Float64Array[] = [];
  for (const p of upper) {
    const z1 = z.pop()!;
    const z2 = z.pop()!;
    sections.push(Float64Array.of(1, -(z1 + z2), z1 * z2, 1, -2 * p.re, p.re * p.re + p.im * p.im));
  }
  while (real.length > 0) {
    const p1 = real.pop()!;
    if (real.length > 0) {
      const p2 = real.pop()!;
      const z1 = z.pop()!;
      const z2 = z.pop()!;
      sections.push(Float64Array.of(1, -(z1 + z2), z1 * z2, 1, -(p1 + p2), p1 * p2));
    } else {
      const z1 = z.pop()!;
      sections.push(Float64Array.of(1, -z1, 0, 1, -p1, 0));
    }
  }
  const sos: Sos = { sections };
  const g = 1 / sosFreqResponse(sos, refHz, fs);
  const first = sections[0]!;
  for (let i = 0; i < 3; i++) first[i]! *= g;
  return sos;
}

/** Digital Butterworth low-pass as second-order sections (SciPy `butter(..., "low", output="sos")`). */
export function butterLowpass(order: number, cutoffHz: number, fs: number): Sos {
  if (!(cutoffHz > 0 && cutoffHz < fs / 2)) {
    throw new RangeError(`butterLowpass: cutoff ${cutoffHz} Hz must satisfy 0 < cutoff < fs/2 = ${fs / 2} Hz`);
  }
  const w = prewarp(cutoffHz, fs);
  const poles = prototypePoles(order).map((p) => bilinear(scale(p, w), fs));
  const zeros = new Array<number>(order).fill(-1);
  return toSos(poles, zeros, 0, fs);
}

/** Digital Butterworth band-pass as second-order sections (SciPy `butter(..., "band", output="sos")`). */
export function butterBandpass(order: number, loHz: number, hiHz: number, fs: number): Sos {
  if (!(loHz > 0 && loHz < hiHz && hiHz < fs / 2)) {
    throw new RangeError(`butterBandpass: edges ${loHz}–${hiHz} Hz must satisfy 0 < lo < hi < fs/2 = ${fs / 2} Hz`);
  }
  const wLo = prewarp(loHz, fs);
  const wHi = prewarp(hiHz, fs);
  const w0 = Math.sqrt(wLo * wHi);
  const bw = wHi - wLo;
  const analog: C[] = [];
  for (const p of prototypePoles(order)) {
    const half = scale(p, bw / 2);
    const root = sqrt(sub(mul(half, half), c(w0 * w0)));
    analog.push(add(half, root), sub(half, root));
  }
  const poles = analog.map((s) => bilinear(s, fs));
  // N zeros at s = 0 -> z = 1; N zeros at s = infinity -> z = -1. Interleave so each section gets one of each.
  const zeros: number[] = [];
  for (let i = 0; i < order; i++) zeros.push(1, -1);
  return toSos(poles, zeros, Math.sqrt(loHz * hiHz), fs);
}

/** Magnitude |H| of the cascade at `hz`. */
export function sosFreqResponse(sos: Sos, hz: number, fs: number): number {
  const w = (2 * Math.PI * hz) / fs;
  const z1 = c(Math.cos(w), -Math.sin(w)); // z^-1
  const z2 = mul(z1, z1);
  let h = c(1);
  for (const s of sos.sections) {
    const num = add(add(c(s[0]!), scale(z1, s[1]!)), scale(z2, s[2]!));
    const den = add(add(c(s[3]!), scale(z1, s[4]!)), scale(z2, s[5]!));
    h = mul(h, div(num, den));
  }
  return abs(h);
}

/** Tremor band edges: 2 Hz to min(20, 0.45 x source frame rate). */
export function tremorBand(sourceFps: number): [number, number] {
  return [2, Math.min(20, 0.45 * sourceFps)];
}
