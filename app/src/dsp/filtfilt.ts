import type { Sos } from "./types";

/** Steady-state DF2T states of each section for a unit step (SciPy `sosfilt_zi`). */
function sosfiltZi(sos: Sos): Float64Array[] {
  let gain = 1;
  return sos.sections.map((s) => {
    const g = (s[0]! + s[1]! + s[2]!) / (1 + s[4]! + s[5]!);
    const z1 = s[2]! - s[5]! * g;
    const z0 = s[1]! - s[4]! * g + z1;
    const zi = Float64Array.of(gain * z0, gain * z1);
    gain *= g;
    return zi;
  });
}

/** Filter x through the cascade (transposed direct form II), states initialised to zi × x[0]. */
function sosfilt(sos: Sos, zi: Float64Array[], x: Float64Array): Float64Array {
  const y = Float64Array.from(x);
  const x0 = x[0]!;
  sos.sections.forEach((s, k) => {
    const b0 = s[0]!, b1 = s[1]!, b2 = s[2]!, a1 = s[4]!, a2 = s[5]!;
    let z0 = zi[k]![0]! * x0;
    let z1 = zi[k]![1]! * x0;
    for (let i = 0; i < y.length; i++) {
      const xi = y[i]!;
      const yi = b0 * xi + z0;
      z0 = b1 * xi - a1 * yi + z1;
      z1 = b2 * xi - a2 * yi;
      y[i] = yi;
    }
  });
  return y;
}

/** Zero-phase forward-backward filtering with odd extension (SciPy `sosfiltfilt`). */
export function sosFiltfilt(sos: Sos, x: Float64Array): Float64Array {
  const n = x.length;
  const padlen = 3 * (2 * sos.sections.length + 1);
  if (n <= padlen) throw new Error(`sosFiltfilt: signal length ${n} must exceed padlen ${padlen}`);
  const ext = new Float64Array(n + 2 * padlen);
  const first = x[0]!;
  const last = x[n - 1]!;
  for (let i = 0; i < padlen; i++) {
    ext[i] = 2 * first - x[padlen - i]!;
    ext[padlen + n + i] = 2 * last - x[n - 2 - i]!;
  }
  ext.set(x, padlen);
  const zi = sosfiltZi(sos);
  const fwd = sosfilt(sos, zi, ext).reverse();
  const back = sosfilt(sos, zi, fwd).reverse();
  return back.slice(padlen, padlen + n);
}
