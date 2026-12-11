import { FrameClock } from "./clock";
import type { FrameMeta, FrameTimes, MpHand, RecordedFrame } from "./types";

export interface PipelineDeps {
  detect: (tS: number) => MpHand[];
  /** Every frame at the current size, including those the clock rejects. */
  onFrame: (f: RecordedFrame) => void;
  onResize: (w: number, h: number) => void;
}

export interface Pipeline {
  /** The clock in use; reset() replaces it, so read it fresh each time. */
  readonly clock: Pick<FrameClock, "source" | "fellBack">;
  onVideoFrame(m: FrameMeta): void;
  reset(): void;
}

function timesOf({ now, mediaTime, presentedFrames, captureTime }: FrameMeta): FrameTimes {
  return { now, mediaTime, presentedFrames, captureTime };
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
      deps.onFrame({ tS, times: timesOf(m), hands: tS === null ? [] : deps.detect(tS) });
    },
    reset() {
      clock = new FrameClock();
      dims = null;
      resized = false;
    },
  };
}
