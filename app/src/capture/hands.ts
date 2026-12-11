import type { LandmarkFrame } from "../dsp/landmarks";
import type { CapturedFrame, HandLabel, MpHand, RawHand, RecordedFrame } from "./types";

/** MediaPipe labels the subject's own hand in an unmirrored image; mirrored input swaps its labels. */
export function userHandLabel(mpLabel: "Left" | "Right", inputMirrored: boolean): HandLabel {
  const left = mpLabel === "Left";
  return left !== inputMirrored ? "left" : "right";
}

/** Two detections with wrists this close (normalised units) are the same hand seen twice. */
const SAME_HAND = 0.05;

export function isSameHand(a: MpHand, b: MpHand): boolean {
  return Math.hypot(a.xy[0]! - b.xy[0]!, a.xy[1]! - b.xy[1]!) <= SAME_HAND;
}

/**
 * At most one hand per label, left before right. Of one hand detected twice, the higher score wins.
 * A label given to two separate hands is dropped: picking one could jump from hand to hand between
 * frames and look like movement.
 */
export function labelHands(hands: MpHand[], inputMirrored: boolean): RawHand[] {
  const out: RawHand[] = [];
  for (const label of ["left", "right"] as const) {
    const same = hands.filter((h) => userHandLabel(h.mpLabel, inputMirrored) === label).sort((a, b) => b.score - a.score);
    const best = same[0];
    if (!best) continue;
    const separate = same.some((h) => !isSameHand(h, best));
    if (!separate) out.push({ label, score: best.score, xy: best.xy });
  }
  return out;
}

/** A stored frame with its hands labelled; null when it has no time. */
export function labelFrame(f: RecordedFrame, inputMirrored: boolean): CapturedFrame | null {
  return f.tS === null ? null : { tS: f.tS, hands: labelHands(f.hands, inputMirrored) };
}

/** Every landmark is inside the picture. MediaPipe guesses the ones outside, so they must not be measured. */
export function isWhole(xy: Float32Array): boolean {
  return xy.every((v) => v >= 0 && v <= 1);
}

/** One LandmarkFrame per captured frame; x scaled by aspect (square units), null when absent or partly out of the picture. */
export function toHandFrames(frames: CapturedFrame[], hand: HandLabel, aspect: number): LandmarkFrame[] {
  return frames.map((f) => {
    const h = f.hands.find((x) => x.label === hand);
    if (!h || !isWhole(h.xy)) return { tS: f.tS, xy: null };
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
