import { describe, expect, it } from "vitest";
import { handSizeFrac, isWhole, labelFrame, labelHands, toHandFrames, userHandLabel } from "./hands";
import type { CapturedFrame, MpHand } from "./types";

const mk = (mpLabel: "Left" | "Right", score: number, x = 0.5, y = 0.25): MpHand => {
  const xy = new Float32Array(42);
  for (let i = 0; i < 21; i++) {
    xy[2 * i] = x;
    xy[2 * i + 1] = y;
  }
  return { mpLabel, score, xy };
};

describe("userHandLabel", () => {
  it("keeps MediaPipe's label unless the input is mirrored", () => {
    expect(userHandLabel("Left", false)).toBe("left");
    expect(userHandLabel("Right", false)).toBe("right");
    expect(userHandLabel("Left", true)).toBe("right");
    expect(userHandLabel("Right", true)).toBe("left");
  });
});

describe("labelHands", () => {
  it('keeps the higher-scoring of two "Left" hands', () => {
    const out = labelHands([mk("Left", 0.6), mk("Left", 0.9)], false);
    expect(out).toHaveLength(1);
    expect(out[0]!.score).toBe(0.9);
    expect(out[0]!.label).toBe("left");
  });
  it("drops a label given to two separate hands: which is which cannot be told", () => {
    const out = labelHands([mk("Left", 0.9, 0.2), mk("Left", 0.8, 0.7), mk("Right", 0.7)], false);
    expect(out.map((h) => h.label)).toEqual(["right"]);
  });
  it("sorts left before right", () => {
    const out = labelHands([mk("Right", 0.8), mk("Left", 0.7)], false);
    expect(out.map((h) => h.label)).toEqual(["left", "right"]);
  });
});

describe("labelFrame", () => {
  it("labels a recorded frame's hands, and skips a frame without a time", () => {
    const hands = [mk("Right", 0.8)];
    expect(labelFrame({ tS: 1, times: null, hands }, false)).toEqual({ tS: 1, hands: [{ label: "right", score: 0.8, xy: hands[0]!.xy }] });
    expect(labelFrame({ tS: 1, times: null, hands }, true)!.hands[0]!.label).toBe("left");
    expect(labelFrame({ tS: null, times: null, hands }, false)).toBeNull();
  });
});

describe("toHandFrames", () => {
  it("multiplies x by aspect and leaves y", () => {
    const hand = mk("Left", 0.9);
    const frames: CapturedFrame[] = [
      { tS: 0, hands: [{ label: "left", score: 0.9, xy: hand.xy }] },
      { tS: 0.1, hands: [] },
    ];
    const out = toHandFrames(frames, "left", 16 / 9);
    expect(out).toHaveLength(2);
    expect(out[0]!.xy![0]).toBeCloseTo(0.8889, 3);
    expect(out[0]!.xy![1]).toBe(0.25);
    expect(hand.xy[0]).toBe(0.5); // input not mutated
    expect(out[1]!.xy).toBeNull();
    expect(out[1]!.tS).toBe(0.1);
  });
});

describe("a hand partly out of the picture", () => {
  const cut = (i: number, v: number) => {
    const h = mk("Left", 0.9);
    h.xy[i] = v;
    return h.xy;
  };
  it("is not whole, whichever edge it crosses", () => {
    expect(isWhole(mk("Left", 0.9).xy)).toBe(true);
    expect(isWhole(cut(8, -0.01))).toBe(false);
    expect(isWhole(cut(8, 1.01))).toBe(false);
    expect(isWhole(cut(9, -0.01))).toBe(false);
    expect(isWhole(cut(9, 1.01))).toBe(false);
  });
  it("counts as missing: the points outside are guesses", () => {
    const frames: CapturedFrame[] = [{ tS: 0, hands: [{ label: "left", score: 0.9, xy: cut(8, -0.01) }] }];
    expect(toHandFrames(frames, "left", 9 / 16)[0]!.xy).toBeNull();
  });
});

describe("handSizeFrac", () => {
  it("is wrist to middle MCP distance", () => {
    const xy = new Float32Array(42);
    xy[0] = 0.5;
    xy[1] = 0.5;
    xy[18] = 0.5;
    xy[19] = 0.3;
    expect(handSizeFrac(xy, 1)).toBeCloseTo(0.2, 6);
  });
});
