import { describe, expect, it } from "vitest";
import { followHand, HandWatch, unclearHand } from "./follow";
import type { MpHand, RecordedFrame } from "./types";

/** A hand with its wrist at (x, y) and a hand size of 0.1 in square units at aspect 1. */
function hand(mpLabel: "Left" | "Right", x: number, y = 0.5, score = 0.9): MpHand {
  const xy = new Float32Array(42);
  for (let i = 0; i < 21; i++) xy.set([x, i === 0 ? y : y - 0.1], 2 * i);
  return { mpLabel, score, xy };
}
const frame = (tS: number, ...hands: MpHand[]): RecordedFrame => ({ tS, times: null, hands });
/** Wrist x of the followed hand in each frame, null where missing. */
const path = (frames: RecordedFrame[], aspect = 1) =>
  followHand(frames, "right", false, aspect).map((f) => f.hand && Math.round(f.hand.xy[0]! * 100) / 100);

/** `n` frames from `startS`, 0.1 s apart. */
const run = (n: number, startS: number, hands: (i: number) => MpHand[]) =>
  Array.from({ length: n }, (_, i) => frame(Math.round((startS + i / 10) * 10) / 10, ...hands(i)));

describe("followHand", () => {
  it("picks the hand with the expected label, from when it first appears", () => {
    expect(path([frame(0), frame(0.1, hand("Left", 0.2)), frame(0.2, hand("Left", 0.2), hand("Right", 0.7))])).toEqual([null, null, 0.7]);
  });

  it("picks the hand that has the label most often, whatever the first frame says", () => {
    const frames = run(10, 0, (i) => (i === 0 ? [hand("Right", 0.2, 0.5, 0.99), hand("Right", 0.7)] : [hand("Left", 0.2), hand("Right", 0.7)]));
    expect(path(frames)).toEqual(Array(10).fill(0.7));
    expect(unclearHand(followHand(frames, "right", false, 1))).toBe(false);
  });

  it("stays with that hand when the labels swap for a moment", () => {
    const frames = run(10, 0, (i) => (i === 4 ? [hand("Right", 0.2), hand("Left", 0.7)] : [hand("Left", 0.2), hand("Right", 0.7)]));
    expect(path(frames)).toEqual(Array(10).fill(0.7));
  });

  it("does not jump to a hand more than one hand size away", () => {
    const frames = [...run(5, 0, () => [hand("Right", 0.5)]), frame(0.5, hand("Right", 0.59)), frame(0.6, hand("Right", 0.7))];
    expect(path(frames).slice(-2)).toEqual([0.59, null]);
  });

  it("measures distance in square units", () => {
    const frames = [...run(3, 0, () => [hand("Right", 0.5)]), frame(0.3, hand("Right", 0.58))];
    expect(path(frames, 1).at(-1)).toBe(0.58);
    expect(path(frames, 2).at(-1)).toBeNull(); // twice as wide: 0.16 away
  });

  it("takes the hand up again elsewhere after 0.5 s without it, not before", () => {
    const frames = [...run(11, 0, () => [hand("Right", 0.2)]), ...run(7, 1.4, () => [hand("Right", 0.8)])]; // last seen at 1.0
    expect(path(frames).slice(-7)).toEqual([null, null, 0.8, 0.8, 0.8, 0.8, 0.8]); // 1.4, 1.5, 1.6 ...
    const wrong = [...run(11, 0, () => [hand("Right", 0.2)]), ...run(7, 1.4, () => [hand("Left", 0.8)])];
    expect(path(wrong).slice(-7)).toEqual(Array(7).fill(null));
  });

  it("never carries on with a second hand once the first is gone", () => {
    const frames = [...run(20, 0, (i) => [hand("Right", 0.2), ...(i > 15 ? [hand("Right", 0.7)] : [])]), ...run(15, 2, () => [hand("Right", 0.7)])];
    expect(path(frames).slice(20)).toEqual(Array(15).fill(null));
  });

  it("is not thrown off by one hand detected twice", () => {
    const frames = run(10, 0, (i) => [hand("Right", 0.5), ...(i % 3 === 1 ? [hand("Left", 0.52, 0.5, 0.95)] : [])]);
    const out = followHand(frames, "right", false, 1);
    expect(out.map((f) => f.hand !== null)).toEqual(Array(10).fill(true));
    expect(out.every((f) => f.rest.length === 0)).toBe(true); // not somebody's other hand
  });

  it("gives the other hands, and skips frames without a time", () => {
    const other = hand("Left", 0.2);
    const out = followHand([frame(0, other, hand("Right", 0.7)), { tS: null, times: null, hands: [] }], "right", false, 1);
    expect(out).toHaveLength(1);
    expect(out[0]!.rest).toEqual([other]);
  });

  it("reads labels the other way round in a mirrored picture", () => {
    expect(followHand([frame(0, hand("Left", 0.3))], "right", true, 1)[0]!.hand).not.toBeNull();
  });
});

describe("unclearHand", () => {
  const unclear = (others: number, extra: MpHand[] = []) =>
    unclearHand(followHand(run(10, 0, (i) => [hand(i < others ? "Left" : "Right", 0.5), ...(i < others ? [] : extra)]), "right", false, 1));
  it("allows the other label in up to 20% of the frames", () => {
    expect(unclear(2)).toBe(false);
    expect(unclear(3)).toBe(true);
  });
  it("is true when two hands both have the expected label", () => {
    expect(unclear(0, [hand("Right", 0.9, 0.5, 0.5)])).toBe(true);
  });
  it("is false when nothing was followed", () => {
    expect(unclearHand([])).toBe(false);
  });
});

describe("HandWatch", () => {
  const lost = (frames: RecordedFrame[]) => {
    const w = new HandWatch("right", false);
    return frames.map((f) => w.update(f, 1));
  };
  it("does not call a hand lost when its label flips", () => {
    const frames = run(30, 0, (i) => [hand(i > 5 ? "Left" : "Right", 0.5)]);
    expect(lost(frames)).toEqual(Array(30).fill(false));
  });
  it("calls it lost after 0.5 s out of view, and not once it is back", () => {
    const frames = run(12, 0, (i) => (i === 0 || i > 9 ? [hand("Right", 0.5)] : []));
    expect(lost(frames)).toEqual([...Array(6).fill(false), ...Array(4).fill(true), false, false]); // from 0.6 s
  });
  it("calls it lost when part of it is out of the picture", () => {
    const cut = hand("Right", 0.5);
    cut.xy[8] = -0.1;
    expect(lost(run(12, 0, (i) => [i === 0 ? hand("Right", 0.5) : cut])).at(-1)).toBe(true);
  });
  it("is not fooled by the other hand", () => {
    expect(lost(run(12, 0, (i) => [hand("Left", 0.1), ...(i === 0 ? [hand("Right", 0.8)] : [])])).at(-1)).toBe(true);
  });
});
