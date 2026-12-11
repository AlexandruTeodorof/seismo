import type { LandmarkFrame } from "../dsp/landmarks";
import type { CapturedFrame, HandLabel, MpHand, RawHand } from "./types";

/** MediaPipe labels the subject's own hand in an unmirrored image; mirrored input swaps its labels. */
export function userHandLabel(mpLabel: "Left" | "Right", inputMirrored: boolean): HandLabel {
  const left = mpLabel === "Left";
  return left !== inputMirrored ? "left" : "right";
}

/** At most one hand per label (higher score wins), left before right. */
export function labelHands(hands: MpHand[], inputMirrored: boolean): RawHand[] {
  const best = new Map<HandLabel, RawHand>();
  for (const h of hands) {
    const label = userHandLabel(h.mpLabel, inputMirrored);
    const cur = best.get(label);
    if (!cur || h.score > cur.score) best.set(label, { label, score: h.score, xy: h.xy });
  }
  const out: RawHand[] = [];
  const l = best.get("left");
  const r = best.get("right");
  if (l) out.push(l);
  if (r) out.push(r);
  return out;
}

/** One LandmarkFrame per captured frame; x scaled by aspect (square units), null when absent. */
export function toHandFrames(frames: CapturedFrame[], hand: HandLabel, aspect: number): LandmarkFrame[] {
  return frames.map((f) => {
    const h = f.hands.find((x) => x.label === hand);
    if (!h) return { tS: f.tS, xy: null };
    const xy = new Float32Array(h.xy);
    for (let i = 0; i < xy.length; i += 2) xy[i] = xy[i]! * aspect;
    return { tS: f.tS, xy };
  });
}

/** Wrist (0) to middle MCP (9) distance in square units (fraction of image height). */
export function handSizeFrac(xy: Float32Array, aspect: number): number {
  const dx = (xy[18]! - xy[0]!) * aspect;
  const dy = xy[19]! - xy[1]!;
  return Math.hypot(dx, dy);
}
