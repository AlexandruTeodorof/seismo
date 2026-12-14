// The direction a point shakes in. Taken from the band-passed x and y, so that slow drift (often much larger) cannot
// pick the direction and hide a tremor that goes another way (T9 fix b). Pure: no DOM.
import { butterBandpass } from "./butter";
import { sosFiltfilt } from "./filtfilt";

export interface XY {
  x: Float64Array;
  y: Float64Array;
}

/** Unit vector of the first principal axis of the points (2x2 covariance eigenvector). */
export function principalAxis({ x, y }: XY): [number, number] {
  const n = x.length;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) {
    mx += x[i]!;
    my += y[i]!;
  }
  mx /= n;
  my /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i]! - mx, dy = y[i]! - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return [Math.cos(theta), Math.sin(theta)];
}

/** The points along a direction, mean removed. */
export function project({ x, y }: XY, [ux, uy]: [number, number]): Float64Array {
  const n = x.length;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) {
    mx += x[i]!;
    my += y[i]!;
  }
  mx /= n;
  my /= n;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = (x[i]! - mx) * ux + (y[i]! - my) * uy;
  return out;
}

/**
 * The unfiltered movement along the tremor's direction: the principal axis of the band-passed (order 4, zero-phase)
 * x and y. Everything after (band power, slow movement, TSI) then reads the same one-dimensional signal as before.
 */
export function alongTremorAxis(p: XY, band: [number, number], fs: number): Float64Array {
  const sos = butterBandpass(4, band[0], band[1], fs);
  return project(p, principalAxis({ x: sosFiltfilt(sos, p.x), y: sosFiltfilt(sos, p.y) }));
}
