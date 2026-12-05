import { welchPsd, welchCsd } from "./welch";

/** Magnitude-squared coherence |Pxy|² / (Pxx·Pyy) at the bin nearest `hz` (nperseg 256, noverlap 128). */
export function coherenceAt(x: Float64Array, y: Float64Array, fs: number, hz: number): number | null {
  if (x.length !== y.length) return null;
  const opts = { nperseg: 256, noverlap: 128, nfft: 256 };
  const px = welchPsd(x, fs, opts);
  if (px.f.length === 0) return null;
  const py = welchPsd(y, fs, opts);
  const { pxy } = welchCsd(x, y, fs, opts);
  let k = 0;
  for (let i = 1; i < px.f.length; i++) {
    if (Math.abs(px.f[i]! - hz) < Math.abs(px.f[k]! - hz)) k = i;
  }
  const pxx = px.p[k]!;
  const pyy = py.p[k]!;
  if (!(pxx > 0) || !(pyy > 0)) return null;
  return (pxy.re[k]! ** 2 + pxy.im[k]! ** 2) / (pxx * pyy);
}
