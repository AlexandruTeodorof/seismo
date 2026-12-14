// The ghost hand: target pose, pose check and "hold it there" timer. Pure: no DOM.
import type { Lang } from "./cues";
import { handSizeFrac, isWhole } from "./hands";
import type { HandLabel, RawHand } from "./types";

/** Target pose and tolerances. Square units are fractions of the image height. Adjustable. */
export const GHOST = {
  handSize: 0.28, // wrist to middle knuckle
  wristX: 0.5, // fraction of the image width
  wristY: 0.82,
  minScale: 0.75, // hand size relative to the ghost
  maxScale: 1.4,
  wristTolerance: 0.5, // hand sizes
  minUp: Math.SQRT1_2, // fingers within 45 degrees of straight up
  minSpread: 0.8, // index tip to little tip, hand sizes
  holdS: 1,
  maxFrameGapS: 0.5,
  forceAfterS: 20,
} as const;

/** Where the ghost's wrist is (fractions of the image, unmirrored) and its hand size (square units). */
export interface PoseTarget {
  wristX: number;
  wristY: number;
  handSize: number;
}

/** Back of a right hand facing the camera, fingers up (unmirrored). Wrist at 0,0; unit = wrist to middle knuckle. */
const RIGHT_HAND: readonly (readonly [number, number])[] = [
  [0, 0],
  [-0.32, -0.22], [-0.58, -0.5], [-0.78, -0.8], [-0.95, -1.02],
  [-0.25, -0.97], [-0.34, -1.45], [-0.39, -1.73], [-0.43, -1.98],
  [0, -1], [0, -1.55], [0, -1.87], [0, -2.12],
  [0.23, -0.94], [0.31, -1.44], [0.36, -1.74], [0.4, -1.98],
  [0.44, -0.82], [0.58, -1.18], [0.67, -1.4], [0.75, -1.6],
];

/** The ghost in unmirrored image coordinates, like MediaPipe's landmarks. */
export function ghostPoints(hand: HandLabel, aspect: number, target: PoseTarget = GHOST): Float32Array {
  const out = new Float32Array(42);
  RIGHT_HAND.forEach(([x, y], i) => {
    out[2 * i] = target.wristX + ((hand === "right" ? x : -x) * target.handSize) / aspect;
    out[2 * i + 1] = target.wristY + y * target.handSize;
  });
  return out;
}

export type GuideHint = "show" | "use" | "palm" | "point" | "closer" | "back" | "align" | "whole" | "spread" | "hold" | "lost";

/** The first thing to correct, or null when the expected hand is on the ghost. */
export function checkPose(
  hands: RawHand[],
  expected: HandLabel,
  aspect: number,
  target: PoseTarget = GHOST,
): Exclude<GuideHint, "hold" | "lost"> | null {
  const hand = hands.find((h) => h.label === expected);
  if (!hand) return hands.length > 0 ? "use" : "show";
  const p = hand.xy;
  // point i relative to the wrist, square units
  const rel = (i: number) => [(p[2 * i]! - p[0]!) * aspect, p[2 * i + 1]! - p[1]!] as const;
  const size = handSizeFrac(p, aspect);
  if (!(size > 0)) return "show";

  const [ix, iy] = rel(5);
  const [lx, ly] = rel(17);
  const turn = ix * ly - iy * lx; // > 0: back of a right hand or palm of a left hand
  if (expected === "right" ? turn <= 0 : turn >= 0) return "palm";
  if (-rel(9)[1] / size < GHOST.minUp) return "point";
  const scale = size / target.handSize;
  if (scale < GHOST.minScale) return "closer";
  if (scale > GHOST.maxScale) return "back";
  const off = Math.hypot((p[0]! - target.wristX) * aspect, p[1]! - target.wristY);
  if (off > GHOST.wristTolerance * target.handSize) return "align";
  if (!isWhole(p)) return "whole";
  const [ax, ay] = rel(8);
  const [bx, by] = rel(20);
  if (Math.hypot(ax - bx, ay - by) / size < GHOST.minSpread) return "spread";
  return null;
}

export interface GuideState<H extends string = GuideHint> {
  hint: H;
  matched: boolean;
  ready: boolean; // matched for GHOST.holdS
}

/** Waits until a check has passed for GHOST.holdS without a break. Times are seconds on one clock. */
export class HoldTimer {
  private since: number | null = null;
  private lastS = -Infinity;

  /** hint null: the check passed on this frame. */
  update<H extends string>(hint: H | null, hold: H, nowS: number): GuideState<H> {
    if (nowS - this.lastS > GHOST.maxFrameGapS) this.since = null;
    this.lastS = nowS;
    if (hint !== null) {
      this.since = null;
      return { hint, matched: false, ready: false };
    }
    this.since ??= nowS;
    return { hint: hold, matched: true, ready: nowS - this.since >= GHOST.holdS };
  }
}

/** Waits until the expected hand has stayed on the ghost. */
export class PositionGuide {
  private timer = new HoldTimer();

  constructor(
    readonly hand: HandLabel,
    private startS: number,
    private target: PoseTarget = GHOST,
    private forceAfterS: number = GHOST.forceAfterS,
  ) {}

  update(hands: RawHand[], aspect: number, nowS: number): GuideState {
    return this.timer.update<GuideHint>(checkPose(hands, this.hand, aspect, this.target), "hold", nowS);
  }

  canForce(nowS: number): boolean {
    return nowS - this.startS >= this.forceAfterS;
  }
}

const same = (text: string) => () => text;

export const GUIDE_TEXT: Record<Lang, Record<GuideHint, (hand: HandLabel) => string>> = {
  en: {
    show: (h) => `Show your ${h} hand`,
    use: (h) => `Use your ${h} hand`,
    palm: same("Turn the back of your hand towards the phone"),
    point: same("Point your fingers up"),
    closer: same("Move your hand closer"),
    back: same("Move your hand back"),
    align: same("Move your hand onto the ghost hand"),
    whole: same("Move back until your whole hand is in view"),
    spread: same("Spread your fingers"),
    hold: same("Good, stay there"),
    lost: same("Bring your hand back into view"),
  },
  ro: {
    show: (h) => `Arătați mâna ${h === "left" ? "stângă" : "dreaptă"}`,
    use: (h) => `Folosiți mâna ${h === "left" ? "stângă" : "dreaptă"}`,
    palm: same("Întoarceți dosul mâinii spre telefon"),
    point: same("Îndreptați degetele în sus"),
    closer: same("Apropiați mâna"),
    back: same("Îndepărtați mâna"),
    align: same("Aduceți mâna peste mâna desenată"),
    whole: same("Îndepărtați mâna până se vede toată"),
    spread: same("Răsfirați degetele"),
    hold: same("Bine, rămâneți așa"),
    lost: same("Aduceți mâna înapoi în imagine"),
  },
};
