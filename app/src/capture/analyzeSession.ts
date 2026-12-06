import { analyzeHand, type HandMetrics, type Insufficient } from "../dsp/analyze";
import { toHandFrames } from "./hands";
import type { Session, SessionMeta } from "./session";

export type HandResult = HandMetrics | Insufficient | null; // null = hand never seen

export function analyzeSession(s: Session): { left: HandResult; right: HandResult; aborted: SessionMeta["aborted"] } {
  const aborted = s.meta.aborted;
  if (aborted !== null) return { left: null, right: null, aborted };
  const aspect = s.meta.imageWidth / s.meta.imageHeight;
  const one = (label: "left" | "right"): HandResult =>
    s.frames.some((f) => f.hands.some((h) => h.label === label)) ? analyzeHand(toHandFrames(s.frames, label, aspect)) : null;
  return { left: one("left"), right: one("right"), aborted };
}
