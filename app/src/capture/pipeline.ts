import { FrameClock } from "./clock";
import { labelHands } from "./hands";
import type { CapturedFrame, FrameMeta, MpHand } from "./types";

export interface PipelineDeps {
  detect: (tS: number) => MpHand[];
  inputMirrored: boolean;
  onFrame: (f: CapturedFrame) => void;
  onResize: (w: number, h: number) => void;
}

export interface Pipeline {
  /** The clock in use; reset() replaces it, so read it fresh each time. */
  readonly clock: Pick<FrameClock, "source" | "fellBack">;
  onVideoFrame(m: FrameMeta): void;
  reset(): void;
}

export function createPipeline(deps: PipelineDeps): Pipeline {
  let clock = new FrameClock();
  let dims: { w: number; h: number } | null = null;
  let resized = false;

  return {
    get clock() {
      return clock;
    },
    onVideoFrame(m) {
      if (resized) return;
      if (!dims) {
        dims = { w: m.width, h: m.height };
      } else if (m.width !== dims.w || m.height !== dims.h) {
        resized = true;
        deps.onResize(m.width, m.height);
        return;
      }
      const tS = clock.next(m);
      if (tS === null) return;
      const hands = labelHands(deps.detect(tS), deps.inputMirrored);
      deps.onFrame({ tS, hands });
    },
    reset() {
      clock = new FrameClock();
      dims = null;
      resized = false;
    },
  };
}
