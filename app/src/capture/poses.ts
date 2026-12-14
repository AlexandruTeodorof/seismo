// The four poses of a scan: their order, where the ghost goes, and the check that starts a recording. Pure: no DOM.
import { GHOST, HoldTimer, PositionGuide, type GuideHint, type GuideState, type PoseTarget } from "./ghost";
import { isWhole } from "./hands";
import type { HandLabel, RawHand } from "./types";

/** In the order of a scan. Rest is last: it needs the phone moved to see the hand on an armrest (founder, 2026-12-14). */
export const POSES = ["fingers_up", "arm_out", "pointing", "rest"] as const;
export type Pose = (typeof POSES)[number];
/** The hand a step asks for; "both" only for fingers pointing, together. */
export type StepHand = HandLabel | "both";
export type Orientation = "portrait" | "landscape";
/** Fingers pointing (pose 3): both hands in one recording, or one at a time. */
export type Pointing = "together" | "each";

export interface PlannedStep {
  pose: Pose;
  hand: StepHand;
}

/** Every scan, always in this order: poses 1 and 2 right then left, pose 3 (pointing), then rest right then left. 7 steps, or 8 one hand at a time. */
export function planSteps(pointing: Pointing): PlannedStep[] {
  const out: PlannedStep[] = [];
  for (const pose of ["fingers_up", "arm_out"] as const) out.push({ pose, hand: "right" }, { pose, hand: "left" });
  if (pointing === "together") out.push({ pose: "pointing", hand: "both" });
  else out.push({ pose: "pointing", hand: "right" }, { pose: "pointing", hand: "left" });
  out.push({ pose: "rest", hand: "right" }, { pose: "rest", hand: "left" });
  return out;
}

export const handsOf = (hand: StepHand): HandLabel[] => (hand === "both" ? ["right", "left"] : [hand]);

export const orientationOf = (w: number, h: number): Orientation => (w >= h ? "landscape" : "portrait");

// ---- where the ghost goes ----

/**
 * One pose for the right hand, on the mirrored picture as the user sees it. The left hand is its mirror image.
 * wristDx: from the centre, in shorter sides (+ = right of the screen); wristY: fraction of the height.
 * length: wrist to middle knuckle, in shorter sides; width: the drawing's width against its length (over 1 when
 * the hand points at the phone and looks shorter); flip: draw the mirror image (the thumb on the other side).
 */
interface Layout {
  wristDx: number;
  wristY: Record<Orientation, number | "middle">; // "middle": the drawn hand is centred on the screen
  towards: "up" | "down" | "centre"; // the way the fingers point on the screen
  length: number;
  width: number;
  flip: boolean;
}

/** Adjustable. Fingers up is the lab's ghost (GHOST) when the phone is on its side. */
const LAYOUT: Record<Pose, Layout> = {
  // upright, the ghost is in the middle of the screen: the instructions are at the top, the record button at the bottom
  fingers_up: { wristDx: 0, wristY: { landscape: GHOST.wristY, portrait: "middle" }, towards: "up", length: GHOST.handSize, width: 1, flip: false },
  // fingers up, palm side drawn: the founder tried fingers down on the phone and preferred this (2026-12-14)
  arm_out: { wristDx: 0, wristY: { landscape: 0.66, portrait: "middle" }, towards: "up", length: 0.17, width: 1.65, flip: true },
  rest: { wristDx: 0, wristY: { landscape: 0.8, portrait: "middle" }, towards: "up", length: 0.12, width: 2.2, flip: true },
  pointing: { wristDx: 0.36, wristY: { landscape: 0.5, portrait: "middle" }, towards: "centre", length: 0.12, width: 1, flip: false },
};

/** Wrist to the longest fingertip of the ghost drawing, in wrist-to-middle-knuckle lengths (GHOST_SVG). */
const REACH = 2.02;

/** Index to little knuckle, against wrist to middle knuckle, for the ghost drawing and the lab's ghost. */
const KNUCKLE_SPAN = 0.72;

/** Where one hand's ghost goes on the screen (mirrored picture), in fractions of the picture's width and height. */
export interface Placement {
  hand: HandLabel;
  wrist: readonly [number, number];
  knuckle: readonly [number, number]; // middle knuckle
  width: number;
  flip: boolean; // draw the mirror image (for the right hand; the left hand is mirrored once more)
}

/** The ghost of one hand, for a picture w x h. */
export function placement(pose: Pose, hand: HandLabel, w: number, h: number): Placement {
  const L = LAYOUT[pose];
  const m = Math.min(w, h);
  const side = hand === "right" ? 1 : -1;
  const wx = 0.5 + (side * L.wristDx * m) / w;
  const y = L.wristY[orientationOf(w, h)];
  const half = (REACH * L.length * m) / h / 2; // half the drawn hand's height, for fingers up or down
  const wy = y !== "middle" ? y : L.towards === "centre" ? 0.5 : 0.5 + (L.towards === "up" ? half : -half);
  const knuckle: [number, number] =
    L.towards === "centre" ? [wx - (side * L.length * m) / w, wy] : [wx, wy + ((L.towards === "up" ? -1 : 1) * L.length * m) / h];
  return { hand, wrist: [wx, wy], knuckle, width: L.width, flip: L.flip };
}

export const placements = (step: PlannedStep, w: number, h: number): Placement[] => handsOf(step.hand).map((hand) => placement(step.pose, hand, w, h));

/** The same placement in MediaPipe's unmirrored image coordinates, with lengths in square units (fractions of the height). */
function target(p: Placement, aspect: number) {
  const wrist = [1 - p.wrist[0], p.wrist[1]] as const;
  const knuckle = [1 - p.knuckle[0], p.knuckle[1]] as const;
  const length = Math.hypot((knuckle[0] - wrist[0]) * aspect, knuckle[1] - wrist[1]);
  return { wrist, knuckle, length, span: KNUCKLE_SPAN * p.width * length };
}

/** For the full check (pose 1). */
export function poseTarget(p: Placement, aspect: number): PoseTarget {
  const t = target(p, aspect);
  return { wristX: t.wrist[0], wristY: t.wrist[1], handSize: t.length };
}

// ---- the simple check (poses 2 to 4) ----

/** Tolerances of the simple check. Adjustable. */
export const SIMPLE = {
  minScale: 0.6, // knuckle span against the ghost's
  maxScale: 1.6,
  near: 0.15, // the hand's centre to the ghost's, in shorter sides
  forceAfterS: 10,
} as const;

type SimpleHint = Extract<GuideHint, "show" | "use" | "whole" | "closer" | "back" | "align">;

/** One hand: fully in view, about the right size, and near its ghost. Null when it is. asked: every hand the step asks for. */
export function checkSimple(hands: RawHand[], p: Placement, aspect: number, asked: readonly HandLabel[] = [p.hand]): SimpleHint | null {
  const hand = hands.find((x) => x.label === p.hand);
  if (!hand) return hands.some((x) => !asked.includes(x.label)) ? "use" : "show";
  const xy = hand.xy;
  if (!isWhole(xy)) return "whole";
  const t = target(p, aspect);
  const span = Math.hypot((xy[34]! - xy[10]!) * aspect, xy[35]! - xy[11]!); // index knuckle (5) to little knuckle (17)
  const scale = span / t.span;
  if (!(scale >= SIMPLE.minScale)) return "closer";
  if (scale > SIMPLE.maxScale) return "back";
  // centre: halfway between the wrist (0) and the middle knuckle (9)
  const cx = (xy[0]! + xy[18]!) / 2 - (t.wrist[0] + t.knuckle[0]) / 2;
  const cy = (xy[1]! + xy[19]!) / 2 - (t.wrist[1] + t.knuckle[1]) / 2;
  if (Math.hypot(cx * aspect, cy) > SIMPLE.near * Math.min(1, aspect)) return "align";
  return null;
}

export type PoseGuideState = GuideState & { hand: HandLabel }; // the hand the hint is about

export interface PoseGuide {
  update(hands: RawHand[], aspect: number, nowS: number): PoseGuideState;
  canForce(nowS: number): boolean;
}

/** Pose 1 uses the full check (the hand's shape too); poses 2 to 4 the simple one, for every hand the step asks for. */
export function poseGuide(step: PlannedStep, w: number, h: number, startS: number): PoseGuide {
  const aspect = w / h;
  const ps = placements(step, w, h);
  if (step.pose === "fingers_up" && step.hand !== "both") {
    const guide = new PositionGuide(step.hand, startS, poseTarget(ps[0]!, aspect));
    return { update: (hands, a, nowS) => ({ ...guide.update(hands, a, nowS), hand: guide.hand }), canForce: (nowS) => guide.canForce(nowS) };
  }
  const timer = new HoldTimer();
  const asked = handsOf(step.hand);
  return {
    update(hands, a, nowS) {
      let hint: SimpleHint | null = null;
      let about = ps[0]!.hand;
      for (const p of ps) {
        hint = checkSimple(hands, p, a, asked);
        about = p.hand;
        if (hint) break;
      }
      return { ...timer.update<GuideHint>(hint, "hold", nowS), hand: about };
    },
    canForce: (nowS) => nowS - startS >= SIMPLE.forceAfterS,
  };
}
