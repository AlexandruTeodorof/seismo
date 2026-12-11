import { describe, expect, it, vi } from "vitest";
import { createPipeline } from "./pipeline";
import type { CapturedFrame, MpHand } from "./types";

const hand = (): MpHand => ({ mpLabel: "Left", score: 0.9, xy: new Float32Array(42) });

function setup(hands: MpHand[] = []) {
  const detect = vi.fn((_tS: number) => hands);
  const frames: CapturedFrame[] = [];
  const onResize = vi.fn();
  const p = createPipeline({ detect, inputMirrored: false, onFrame: (f) => frames.push(f), onResize });
  return { detect, frames, onResize, p };
}

describe("pipeline", () => {
  it("drops duplicate clock frames without calling detect", () => {
    const { detect, frames, p } = setup();
    p.onVideoFrame({ now: 0, mediaTime: 1, width: 1280, height: 720 });
    p.onVideoFrame({ now: 5, mediaTime: 1, width: 1280, height: 720 });
    expect(detect).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(1);
  });

  it("passes tS in seconds to detect and emits labelled frames", () => {
    const { detect, frames, p } = setup([hand()]);
    p.onVideoFrame({ now: 0, mediaTime: 10, width: 1280, height: 720 });
    p.onVideoFrame({ now: 20, mediaTime: 10.5, width: 1280, height: 720 });
    expect(detect.mock.calls.map((c) => c[0])).toEqual([0, 0.5]);
    expect(frames[1]!.tS).toBe(0.5);
    expect(frames[1]!.hands[0]!.label).toBe("left");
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
