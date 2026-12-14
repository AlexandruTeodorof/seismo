// How a hand was framed in a recording, to tell when a later one was framed differently. Pure: no DOM.
import { handSizeFrac, isWhole } from "./hands";
import { COMPARISON_WINDOW } from "./session";
import type { CapturedFrame, HandLabel } from "./types";

/** Medians over the comparison window (seconds 2 to 29.5). */
export interface Framing {
  size: number; // wrist to middle knuckle, square units (fraction of the image height)
  palm: number; // index to little knuckle, against size: changes with the viewing angle
}

/** Two recordings are framed the same when both values are within this fraction. Adjustable. */
export const FRAMING_TOLERANCE = 0.2;
/** Fewer whole frames than this in the window: framing unknown. */
const MIN_FRAMES = 10;

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

export function measureFraming(frames: CapturedFrame[], hand: HandLabel, aspect: number): Framing | null {
  const sizes: number[] = [];
  const palms: number[] = [];
  for (const f of frames) {
    if (f.tS < COMPARISON_WINDOW.startS || f.tS > COMPARISON_WINDOW.endS) continue;
    const xy = f.hands.find((h) => h.label === hand)?.xy;
    if (!xy || !isWhole(xy)) continue;
    const size = handSizeFrac(xy, aspect);
    if (!(size > 0)) continue;
    sizes.push(size);
    palms.push(Math.hypot((xy[34]! - xy[10]!) * aspect, xy[35]! - xy[11]!) / size);
  }
  if (sizes.length < MIN_FRAMES) return null;
  return { size: median(sizes), palm: median(palms) };
}

export function sameFraming(a: Framing, reference: Framing): boolean {
  const near = (x: number, ref: number) => Math.abs(x / ref - 1) <= FRAMING_TOLERANCE;
  return near(a.size, reference.size) && near(a.palm, reference.palm);
}
