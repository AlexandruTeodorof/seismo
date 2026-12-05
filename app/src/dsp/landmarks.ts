import { FINGERS, type Finger } from "./types";

/**
 * One camera frame. `tS` is in seconds. `xy` holds 21 × (x, y) in SQUARE units (equal scale on
 * both axes): MediaPipe's normalised coords are not square on non-square images, so the caller must
 * multiply x by (imageWidth / imageHeight) before passing frames. null = hand not detected.
 */
export interface LandmarkFrame {
  tS: number;
  xy: Float32Array | null;
}

export interface HandSignals {
  t: Float64Array; // frame times with a detected hand
  fingers: Record<Finger, { tip: Float64Array; flexionDeg: Float64Array }>;
  wrist: Float64Array; // wrist displacement along its principal axis
  handSize: number;
}

const TIP: Record<Finger, number> = { thumb: 4, index: 8, middle: 12, ring: 16, little: 20 };
// Flexion: angle between vectors a→b and b→c.
const FLEX: Record<Finger, [number, number, number]> = {
  thumb: [1, 2, 3],
  index: [0, 5, 6],
  middle: [0, 9, 10],
  ring: [0, 13, 14],
  little: [0, 17, 18],
};

/** A frame counts as detected when it has 21 finite (x, y) pairs. */
export function isDetected(f: LandmarkFrame): f is { tS: number; xy: Float32Array } {
  if (f.xy === null || f.xy.length < 42) return false;
  for (let i = 0; i < 42; i++) if (!Number.isFinite(f.xy[i]!)) return false;
  return true;
}

function median(v: Float64Array): number {
  const s = Float64Array.from(v).sort();
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : 0.5 * (s[m - 1]! + s[m]!);
}

/** Project 2-D points onto their first principal axis (2×2 covariance eigenvector), mean removed. */
function principalProjection(x: Float64Array, y: Float64Array): Float64Array {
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
  const ux = Math.cos(theta), uy = Math.sin(theta);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = (x[i]! - mx) * ux + (y[i]! - my) * uy;
  return out;
}

/** Per-finger tip and flexion signals plus wrist signal, normalised by hand size. Null if < 2 detected frames. */
export function handSignals(frames: LandmarkFrame[]): HandSignals | null {
  const det = frames.filter(isDetected);
  const n = det.length;
  if (n < 2) return null;
  const px = (k: number, i: number) => det[i]!.xy[2 * k]!;
  const py = (k: number, i: number) => det[i]!.xy[2 * k + 1]!;

  const sizes = new Float64Array(n);
  for (let i = 0; i < n; i++) sizes[i] = Math.hypot(px(9, i) - px(0, i), py(9, i) - py(0, i));
  const handSize = median(sizes);
  if (!(handSize > 0)) return null;

  const t = Float64Array.from(det, (f) => f.tS);
  const wx = Float64Array.from(det, (_, i) => px(0, i) / handSize);
  const wy = Float64Array.from(det, (_, i) => py(0, i) / handSize);

  const fingers = {} as HandSignals["fingers"];
  for (const f of FINGERS) {
    const k = TIP[f];
    const tx = Float64Array.from(det, (_, i) => (px(k, i) - px(0, i)) / handSize);
    const ty = Float64Array.from(det, (_, i) => (py(k, i) - py(0, i)) / handSize);
    const [a, b, c] = FLEX[f];
    const flexionDeg = Float64Array.from(det, (_, i) => {
      const ux = px(b, i) - px(a, i), uy = py(b, i) - py(a, i);
      const vx = px(c, i) - px(b, i), vy = py(c, i) - py(b, i);
      return (Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) * 180) / Math.PI;
    });
    fingers[f] = { tip: principalProjection(tx, ty), flexionDeg };
  }
  return { t, fingers, wrist: principalProjection(wx, wy), handSize };
}
