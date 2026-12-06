import { peakInBand } from "./spectral";
import { welchPsd } from "./welch";

/** Peak-frequency variability: 4 s windows, 1 s step, Hann periodogram (nfft 1024). */
export function frequencyVariability(
  x: Float64Array,
  fs: number,
  band: [number, number],
): { windowPeaksHz: Float64Array; sdHz: number; cv: number } | null {
  const win = Math.round(4 * fs);
  const step = Math.round(fs);
  const peaks: number[] = [];
  for (let s = 0; s + win <= x.length; s += step) {
    const { f, p } = welchPsd(x.subarray(s, s + win), fs, {
      nperseg: win,
      noverlap: 0,
      nfft: 1024,
    });
    const pk = peakInBand(f, p, band);
    if (!Number.isNaN(pk)) peaks.push(pk);
  }
  if (peaks.length < 2) return null;
  const n = peaks.length;
  const mean = peaks.reduce((a, b) => a + b, 0) / n;
  const sdHz = Math.sqrt(peaks.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  return { windowPeaksHz: Float64Array.from(peaks), sdHz, cv: mean > 0 ? sdHz / mean : 0 };
}
