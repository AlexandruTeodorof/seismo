import { fft } from "./fft";

export interface WelchOpts {
  nperseg?: number;
  noverlap?: number;
  nfft?: number;
}

/** Periodic Hann window (scipy get_window("hann", n)). */
export function hann(n: number): Float64Array {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}

/** Shared engine: averaged one-sided conj(X)·Y with density scaling. */
function welchCore(x: Float64Array, y: Float64Array, fs: number, opts: WelchOpts) {
  const nperseg = opts.nperseg ?? Math.round(4 * fs);
  const noverlap = opts.noverlap ?? Math.round(2 * fs);
  const nfft = opts.nfft ?? nperseg;
  if (noverlap >= nperseg) throw new RangeError(`noverlap (${noverlap}) must be < nperseg (${nperseg})`);
  if (nperseg > nfft) throw new RangeError(`nperseg (${nperseg}) must be <= nfft (${nfft})`);
  const nBins = (nfft >> 1) + 1;
  const f = new Float64Array(nBins);
  for (let k = 0; k < nBins; k++) f[k] = (k * fs) / nfft;
  const re = new Float64Array(nBins);
  const im = new Float64Array(nBins);
  if (x.length < nperseg || y.length < nperseg) {
    return { f: new Float64Array(0), re: new Float64Array(0), im: new Float64Array(0) };
  }
  const w = hann(nperseg);
  let s2 = 0;
  for (let i = 0; i < nperseg; i++) s2 += w[i]! * w[i]!;
  const scale = 1 / (fs * s2);
  const step = nperseg - noverlap;
  const ar = new Float64Array(nfft);
  const ai = new Float64Array(nfft);
  const br = new Float64Array(nfft);
  const bi = new Float64Array(nfft);
  let nSeg = 0;
  for (let start = 0; start + nperseg <= x.length; start += step) {
    ar.fill(0);
    ai.fill(0);
    br.fill(0);
    bi.fill(0);
    let mx = 0;
    let my = 0;
    for (let i = 0; i < nperseg; i++) {
      mx += x[start + i]!;
      my += y[start + i]!;
    }
    mx /= nperseg;
    my /= nperseg;
    for (let i = 0; i < nperseg; i++) {
      ar[i] = (x[start + i]! - mx) * w[i]!;
      br[i] = (y[start + i]! - my) * w[i]!;
    }
    fft(ar, ai);
    fft(br, bi);
    for (let k = 0; k < nBins; k++) {
      // conj(X)·Y
      re[k] = re[k]! + ar[k]! * br[k]! + ai[k]! * bi[k]!;
      im[k] = im[k]! + ar[k]! * bi[k]! - ai[k]! * br[k]!;
    }
    nSeg++;
  }
  const nyquistBin = nfft % 2 === 0 ? nBins - 1 : -1;
  for (let k = 0; k < nBins; k++) {
    const dbl = k === 0 || k === nyquistBin ? 1 : 2;
    re[k] = (re[k]! * scale * dbl) / nSeg;
    im[k] = (im[k]! * scale * dbl) / nSeg;
  }
  return { f, re, im };
}

export function welchPsd(
  x: Float64Array,
  fs: number,
  opts: WelchOpts = {},
): { f: Float64Array; p: Float64Array } {
  const r = welchCore(x, x, fs, opts);
  return { f: r.f, p: r.re };
}

export function welchCsd(
  x: Float64Array,
  y: Float64Array,
  fs: number,
  opts: WelchOpts = {},
): { f: Float64Array; pxy: { re: Float64Array; im: Float64Array } } {
  const r = welchCore(x, y, fs, opts);
  return { f: r.f, pxy: { re: r.re, im: r.im } };
}
