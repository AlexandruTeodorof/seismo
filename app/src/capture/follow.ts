// Follows the one hand a step asked for from frame to frame, because MediaPipe's left/right label can flip.
import { handSizeFrac, userHandLabel } from "./hands";
import type { HandLabel, MpHand, RecordedFrame } from "./types";

export const FOLLOW = {
  maxJump: 1, // wrist movement since the hand was last seen, in hand sizes
  restartS: 0.5, // unseen for longer than this: look for it by label again
  maxOtherLabel: 0.2, // of the followed frames; more than this and it was probably the other hand
} as const;

export interface FollowedFrame {
  tS: number;
  hand: MpHand | null; // the followed hand; null when missing
  expectedLabel: boolean; // whether MediaPipe gave `hand` the expected label
  rest: MpHand[]; // every other hand
}

export function followHand(frames: RecordedFrame[], expected: HandLabel, inputMirrored: boolean, aspect: number): FollowedFrame[] {
  const isExpected = (h: MpHand) => userHandLabel(h.mpLabel, inputMirrored) === expected;
  let last: { tS: number; hand: MpHand } | null = null;
  const out: FollowedFrame[] = [];
  for (const { tS, hands } of frames) {
    if (tS === null) continue;
    if (last && tS - last.tS > FOLLOW.restartS) last = null;
    const hand: MpHand | null = last ? nearest(hands, last.hand, aspect) : best(hands.filter(isExpected));
    if (hand) last = { tS, hand };
    out.push({ tS, hand, expectedLabel: hand !== null && isExpected(hand), rest: hands.filter((h) => h !== hand) });
  }
  return out;
}

/** The followed hand probably wasn't the one asked for. */
export function mostlyOtherLabel(frames: FollowedFrame[]): boolean {
  const followed = frames.filter((f) => f.hand !== null);
  return followed.filter((f) => !f.expectedLabel).length > FOLLOW.maxOtherLabel * followed.length;
}

function best(hands: MpHand[]): MpHand | null {
  return hands.reduce<MpHand | null>((a, b) => (a && a.score >= b.score ? a : b), null);
}

/** The hand whose wrist is closest to where it was, unless it would have to jump. */
function nearest(hands: MpHand[], from: MpHand, aspect: number): MpHand | null {
  let found: MpHand | null = null;
  let least = FOLLOW.maxJump * handSizeFrac(from.xy, aspect);
  for (const h of hands) {
    const d = Math.hypot((h.xy[0]! - from.xy[0]!) * aspect, h.xy[1]! - from.xy[1]!);
    if (d <= least) {
      found = h;
      least = d;
    }
  }
  return found;
}
