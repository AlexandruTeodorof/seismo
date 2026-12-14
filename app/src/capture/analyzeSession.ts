import { analyzeHand, type HandMetrics, type Insufficient } from "../dsp/analyze";
import type { LandmarkFrame } from "../dsp/landmarks";
import { followHand, unclearHand } from "./follow";
import { measureFraming, type Framing } from "./framing";
import { labelFrame, toHandFrames } from "./hands";
import { COMPARISON_WINDOW, coversWindow, type Session, type SessionMeta } from "./session";
import type { CapturedFrame, HandLabel, RecordedFrame } from "./types";

/** Why a hand wasn't measured: the window isn't fully recorded, or it was probably the other hand. */
export type Unusable = { reason: "incomplete" | "wrong_hand" };
export type HandResult = HandMetrics | Insufficient | Unusable | null; // null = hand never seen

export interface SessionAnalysis {
  left: HandResult;
  right: HandResult;
  aborted: SessionMeta["aborted"]; // a recording stopped after the window is still measured
  framing: Record<HandLabel, Framing | null>; // how each hand was framed; null: not enough of it seen
}

export function analyzeSession(s: Session): SessionAnalysis {
  const { imageWidth, imageHeight, inputMirrored, guide, aborted } = s.meta;
  const aspect = imageWidth / imageHeight;
  const complete = coversWindow(s);

  const measure = (frames: CapturedFrame[], label: HandLabel): HandResult => {
    if (!frames.some((f) => f.hands.some((h) => h.label === label))) return null;
    if (!complete) return { reason: "incomplete" };
    return analyzeHand(inWindow(toHandFrames(frames, label, aspect)));
  };
  const byLabel = (frames: RecordedFrame[]) => frames.map((f) => labelFrame(f, inputMirrored)).filter((f) => f !== null);
  const framed = (frames: CapturedFrame[], label: HandLabel) => (complete ? measureFraming(frames, label, aspect) : null);

  if (!guide) {
    const frames = byLabel(s.frames);
    return {
      left: measure(frames, "left"),
      right: measure(frames, "right"),
      aborted,
      framing: { left: framed(frames, "left"), right: framed(frames, "right") },
    };
  }

  // One hand was asked for: follow it. Any other hand still goes by its label.
  const followed = followHand(s.frames, guide, inputMirrored, aspect);
  const askedFrames: CapturedFrame[] = followed.map(({ tS, hand }) => ({ tS, hands: hand ? [{ label: guide, score: hand.score, xy: hand.xy }] : [] }));
  const asked = (): HandResult => {
    if (complete) {
      const seen = s.frames.some((f) => f.hands.length > 0);
      const wrong = followed.every((f) => f.hand === null) ? seen : unclearHand(followed.filter(isInWindow));
      if (wrong) return { reason: "wrong_hand" };
    }
    return measure(askedFrames, guide);
  };
  const other: HandLabel = guide === "left" ? "right" : "left";
  const restFrames = byLabel(followed.map((f) => ({ tS: f.tS, times: null, hands: f.rest })));
  const rest = measure(restFrames, other);
  const result = asked();
  const wrong = result !== null && "reason" in result && result.reason === "wrong_hand";
  const askedFraming = wrong ? null : framed(askedFrames, guide);
  const restFraming = framed(restFrames, other);
  return guide === "left"
    ? { left: result, right: rest, aborted, framing: { left: askedFraming, right: restFraming } }
    : { left: rest, right: result, aborted, framing: { left: restFraming, right: askedFraming } };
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
