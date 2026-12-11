import { analyzeHand, type HandMetrics, type Insufficient } from "../dsp/analyze";
import type { LandmarkFrame } from "../dsp/landmarks";
import { followHand, mostlyOtherLabel } from "./follow";
import { labelFrame, toHandFrames } from "./hands";
import type { Session, SessionMeta } from "./session";
import type { CapturedFrame, HandLabel, RecordedFrame } from "./types";

/** Every recording is measured over these seconds, so recordings of different lengths compare. */
export const COMPARISON_WINDOW = { startS: 2, endS: 29.5 } as const;

/** Why a hand wasn't measured: the window isn't fully recorded, or it was probably the other hand. */
export type Unusable = { reason: "incomplete" | "wrong_hand" };
export type HandResult = HandMetrics | Insufficient | Unusable | null; // null = hand never seen

export interface SessionAnalysis {
  left: HandResult;
  right: HandResult;
  aborted: SessionMeta["aborted"]; // a recording stopped after the window is still measured
}

export function analyzeSession(s: Session): SessionAnalysis {
  const { imageWidth, imageHeight, inputMirrored, guide, aborted } = s.meta;
  const aspect = imageWidth / imageHeight;
  const complete = s.frames.some((f) => f.tS !== null && f.tS >= COMPARISON_WINDOW.endS);

  const measure = (frames: CapturedFrame[], label: HandLabel): HandResult => {
    if (!frames.some((f) => f.hands.some((h) => h.label === label))) return null;
    if (!complete) return { reason: "incomplete" };
    return analyzeHand(inWindow(toHandFrames(frames, label, aspect)));
  };
  const byLabel = (frames: RecordedFrame[]) => frames.map((f) => labelFrame(f, inputMirrored)).filter((f) => f !== null);

  if (!guide) {
    const frames = byLabel(s.frames);
    return { left: measure(frames, "left"), right: measure(frames, "right"), aborted };
  }

  // One hand was asked for: follow it. Any other hand still goes by its label.
  const followed = followHand(s.frames, guide, inputMirrored, aspect);
  const asked = (): HandResult => {
    if (complete) {
      const seen = s.frames.some((f) => f.hands.length > 0);
      const wrong = followed.every((f) => f.hand === null) ? seen : mostlyOtherLabel(followed.filter(isInWindow));
      if (wrong) return { reason: "wrong_hand" };
    }
    return measure(followed.map(({ tS, hand }) => ({ tS, hands: hand ? [{ label: guide, score: hand.score, xy: hand.xy }] : [] })), guide);
  };
  const other: HandLabel = guide === "left" ? "right" : "left";
  const rest = measure(byLabel(followed.map((f) => ({ tS: f.tS, times: null, hands: f.rest }))), other);
  return guide === "left" ? { left: asked(), right: rest, aborted } : { left: rest, right: asked(), aborted };
}

const isInWindow = (f: { tS: number }) => f.tS >= COMPARISON_WINDOW.startS && f.tS <= COMPARISON_WINDOW.endS;

/** A pause this long at either end of the window is marked, or analyzeHand couldn't see it. */
const EDGE_GAP_S = 0.2;

function inWindow(frames: LandmarkFrame[]): LandmarkFrame[] {
  const { startS, endS } = COMPARISON_WINDOW;
  const out = frames.filter(isInWindow);
  if (!(out.length > 0 && out[0]!.tS - startS <= EDGE_GAP_S)) out.unshift({ tS: startS, xy: null });
  if (endS - out[out.length - 1]!.tS > EDGE_GAP_S) out.push({ tS: endS, xy: null });
  return out;
}
