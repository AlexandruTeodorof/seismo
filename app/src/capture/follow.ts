// Follows the one hand a step asked for from frame to frame, because MediaPipe's left/right label can flip.
import { handSizeFrac, isSameHand, isWhole, userHandLabel } from "./hands";
import type { HandLabel, MpHand, RecordedFrame } from "./types";

export const FOLLOW = {
  maxJump: 1, // wrist movement since the hand was last seen, in hand sizes
  restartS: 0.5, // unseen for longer than this: it may come back anywhere
  maxUnclear: 0.2, // of the followed frames; with more than this, it may have been the other hand
} as const;

export interface FollowedFrame {
  tS: number;
  hand: MpHand | null; // the followed hand; null when missing
  clear: boolean; // `hand`, and no other, has the expected label
  rest: MpHand[]; // the other hands, without second sightings of `hand`
}

type TimedFrame = RecordedFrame & { tS: number };

/** One hand, for as long as it can be followed by position. */
interface Track {
  hands: Map<number, MpHand>; // by frame index
  startS: number;
  endS: number;
  last: MpHand;
  expected: number; // frames in which it had the expected label
}

/**
 * Follows every hand by position, then picks the one with the expected label most often. If that hand
 * went out of view, later and earlier tracks that mostly have the label are taken as the same hand.
 */
export function followHand(recorded: RecordedFrame[], expected: HandLabel, inputMirrored: boolean, aspect: number): FollowedFrame[] {
  const frames = recorded.filter((f): f is TimedFrame => f.tS !== null);
  const isExpected = (h: MpHand) => userHandLabel(h.mpLabel, inputMirrored) === expected;

  const found = new Map<number, MpHand>();
  const picked: Track[] = [];
  for (const t of trackHands(frames, isExpected, aspect).sort((a, b) => b.expected - a.expected)) {
    if (t.expected === 0) break;
    if (picked.length > 0 && t.expected <= t.hands.size / 2) continue;
    if ([...t.hands.keys()].some((i) => found.has(i))) continue; // seen at the same time: another hand
    const apart = (tS: number) => picked.every((p) => tS - p.endS > FOLLOW.restartS || p.startS - tS > FOLLOW.restartS);
    for (const [i, h] of t.hands) if (apart(frames[i]!.tS)) found.set(i, h);
    picked.push(t);
  }

  return frames.map(({ tS, hands }, i) => {
    const hand = found.get(i) ?? null;
    const rest = hands.filter((h) => h !== hand && !(hand && isSameHand(h, hand)));
    return { tS, hand, clear: hand !== null && isExpected(hand) && !rest.some(isExpected), rest };
  });
}

/** The followed hand may not be the one asked for. */
export function unclearHand(frames: FollowedFrame[]): boolean {
  const followed = frames.filter((f) => f.hand !== null);
  return followed.filter((f) => !f.clear).length > FOLLOW.maxUnclear * followed.length;
}

function trackHands(frames: TimedFrame[], isExpected: (h: MpHand) => boolean, aspect: number): Track[] {
  const tracks: Track[] = [];
  frames.forEach(({ tS, hands }, i) => {
    const add = (t: Track, h: MpHand) => {
      t.hands.set(i, h);
      t.endS = tS;
      t.last = h;
      if (isExpected(h)) t.expected++;
    };
    // closest pairs first, each track and hand once
    const pairs = tracks
      .filter((t) => tS - t.endS <= FOLLOW.restartS)
      .flatMap((t) => hands.filter((h) => isNear(h, t.last, aspect)).map((h) => ({ t, h, gap: wristGap(h, t.last, aspect) })))
      .sort((a, b) => a.gap - b.gap);
    const taken: MpHand[] = [];
    for (const { t, h } of pairs) {
      if (t.hands.has(i) || taken.includes(h)) continue;
      add(t, h);
      taken.push(h);
    }
    for (const h of [...hands].sort((a, b) => b.score - a.score)) {
      if (taken.some((x) => x === h || isSameHand(x, h))) continue;
      const t: Track = { hands: new Map(), startS: tS, endS: tS, last: h, expected: 0 };
      add(t, h);
      tracks.push(t);
      taken.push(h);
    }
  });
  return tracks;
}

/** Live: tells when the hand asked for has been out of view for a while. Times start at 0. */
export class HandWatch {
  private last: MpHand | null = null;
  private lastS = 0; // last seen at all
  private wholeS = 0; // last seen whole

  constructor(
    private expected: HandLabel,
    private inputMirrored: boolean,
  ) {}

  /** True while the hand is lost. */
  update({ tS, hands }: RecordedFrame, aspect: number): boolean {
    if (tS === null) return false;
    const last = tS - this.lastS > FOLLOW.restartS ? null : this.last;
    const hand = last
      ? hands.filter((h) => isNear(h, last, aspect)).sort((a, b) => wristGap(a, last, aspect) - wristGap(b, last, aspect))[0]
      : hands.find((h) => userHandLabel(h.mpLabel, this.inputMirrored) === this.expected);
    if (hand) {
      this.last = hand;
      this.lastS = tS;
      if (isWhole(hand.xy)) this.wholeS = tS;
    }
    return tS - this.wholeS > FOLLOW.restartS;
  }
}

/** Distance between two wrists, in square units. */
function wristGap(a: MpHand, b: MpHand, aspect: number): number {
  return Math.hypot((a.xy[0]! - b.xy[0]!) * aspect, a.xy[1]! - b.xy[1]!);
}

/** Close enough to where it was to be the same hand, moved. */
function isNear(h: MpHand, was: MpHand, aspect: number): boolean {
  return wristGap(h, was, aspect) <= FOLLOW.maxJump * handSizeFrac(was.xy, aspect);
}
