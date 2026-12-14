import type { NewStep } from "../store/store";
import type { Session, SessionMeta } from "../capture/session";
import { testMeta } from "./meta";

/** A short recording with everything a stored one can hold. */
export function testSession(over: Partial<SessionMeta> = {}): Session {
  const ramp = (n: number, k: number) => Float32Array.from({ length: n }, (_, i) => (i + k) / 100);
  const hand = (k: number) => ({ mpLabel: "Right" as const, score: 0.9 - k / 10, xy: ramp(42, k), z: ramp(21, k), world: ramp(63, k) });
  return {
    meta: { ...testMeta(), ...over },
    frames: [
      { tS: 0, times: { now: 10, mediaTime: 1, captureTime: 9, presentedFrames: 1 }, hands: [hand(0), hand(1)] },
      { tS: null, times: { now: 12 }, hands: [] },
      { tS: 0.04, times: { now: 50, mediaTime: 1.04, captureTime: 49, presentedFrames: 2 }, hands: [] },
    ],
  };
}

/** What a step asks for: fingers up with this hand, the phone on its side. */
export const about = (hand: "left" | "right" | "both" = "right", over: Partial<NewStep> = {}): NewStep => ({
  pose: "fingers_up",
  hand,
  orientation: "landscape",
  phoneMoved: false,
  ...over,
});
