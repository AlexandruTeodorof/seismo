import { describe, expect, it, vi } from "vitest";
import { createPipeline } from "./pipeline";
import type { MpHand, RecordedFrame } from "./types";

const hand = (): MpHand => ({ mpLabel: "Left", score: 0.9, xy: new Float32Array(42) });

function setup(hands: MpHand[] = []) {
  const detect = vi.fn((_tS: number) => hands);
  const frames: RecordedFrame[] = [];
  const onResize = vi.fn();
  const p = createPipeline({ detect, onFrame: (f) => frames.push(f), onResize });
  return { detect, frames, onResize, p };
}

describe("pipeline", () => {
  it("does not call detect on duplicate frames, but still passes them on", () => {
    const { detect, frames, p } = setup();
    p.onVideoFrame({ now: 0, mediaTime: 1, width: 1280, height: 720 });
    p.onVideoFrame({ now: 5, mediaTime: 1, width: 1280, height: 720 });
    expect(detect).toHaveBeenCalledTimes(1);
    expect(frames[1]).toEqual({ tS: null, times: { now: 5, mediaTime: 1 }, hands: [] });
  });

  it("passes on every source time and every hand, whatever its label", () => {
    const { frames, p } = setup([hand(), hand()]);
    p.onVideoFrame({ now: 3, mediaTime: 1, captureTime: 2, presentedFrames: 9, width: 1280, height: 720 });
    expect(frames[0]!.times).toEqual({ now: 3, mediaTime: 1, captureTime: 2, presentedFrames: 9 });
    expect(frames[0]!.hands).toHaveLength(2);
  });

  it("passes tS in seconds to detect and emits frames", () => {
    const { detect, frames, p } = setup([hand()]);
    p.onVideoFrame({ now: 0, mediaTime: 10, width: 1280, height: 720 });
    p.onVideoFrame({ now: 20, mediaTime: 10.5, width: 1280, height: 720 });
    expect(detect.mock.calls.map((c) => c[0])).toEqual([0, 0.5]);
    expect(frames[1]!.tS).toBe(0.5);
    expect(frames[1]!.hands[0]!.mpLabel).toBe("Left");
  });

  it("stops on resize until reset", () => {
    const { detect, frames, onResize, p } = setup();
    p.onVideoFrame({ now: 0, mediaTime: 0, width: 1280, height: 720 });
    p.onVideoFrame({ now: 10, mediaTime: 0.1, width: 720, height: 1280 });
    p.onVideoFrame({ now: 20, mediaTime: 0.2, width: 720, height: 1280 });
    expect(onResize).toHaveBeenCalledTimes(1);
    expect(onResize).toHaveBeenCalledWith(720, 1280);
    expect(frames).toHaveLength(1);
    expect(detect).toHaveBeenCalledTimes(1);
    p.reset();
    p.onVideoFrame({ now: 30, mediaTime: 0.3, width: 720, height: 1280 });
    expect(frames).toHaveLength(2);
    expect(frames[1]!.tS).toBe(0);
  });

  it("detects on every frame when mediaTime is stuck but presentedFrames advances", () => {
    const { detect, frames, p } = setup();
    for (let i = 0; i < 5; i++) {
      p.onVideoFrame({ now: 1000 + i * 33, mediaTime: 7, presentedFrames: i + 1, captureTime: 500 + i * 33, width: 720, height: 1280 });
    }
    expect(detect).toHaveBeenCalledTimes(5);
    expect(frames).toHaveLength(5);
    expect(frames[4]!.tS).toBeCloseTo(0.132, 6);
  });
});
