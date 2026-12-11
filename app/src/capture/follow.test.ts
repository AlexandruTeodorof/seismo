import { describe, expect, it } from "vitest";
import { followHand, mostlyOtherLabel } from "./follow";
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

describe("followHand", () => {
  it("starts on the first hand with the expected label", () => {
    expect(path([frame(0), frame(0.1, hand("Left", 0.2)), frame(0.2, hand("Left", 0.2), hand("Right", 0.7))])).toEqual([null, null, 0.7]);
  });

  it("starts on the higher score when two hands have the expected label", () => {
    expect(path([frame(0, hand("Right", 0.2, 0.5, 0.6), hand("Right", 0.7, 0.5, 0.9))])).toEqual([0.7]);
  });

  it("stays with the same hand when labels swap", () => {
    expect(path([frame(0, hand("Left", 0.2), hand("Right", 0.7)), frame(0.1, hand("Right", 0.2), hand("Left", 0.71))])).toEqual([0.7, 0.71]);
  });

  it("does not jump to a hand more than one hand size away", () => {
    expect(path([frame(0, hand("Right", 0.5)), frame(0.1, hand("Right", 0.59)), frame(0.2, hand("Right", 0.7))])).toEqual([0.5, 0.59, null]);
  });

  it("measures distance in square units", () => {
    const frames = [frame(0, hand("Right", 0.5)), frame(0.1, hand("Right", 0.58))];
    expect(path(frames, 1)).toEqual([0.5, 0.58]);
    expect(path(frames, 2)).toEqual([0.5, null]); // twice as wide: 0.16 away
  });

  it("starts again by label after 0.5 s without the hand, not before", () => {
    const start = frame(0, hand("Right", 0.2));
    const away = (tS: number) => frame(tS, hand("Right", 0.8));
    expect(path([start, away(0.4), away(0.5), away(0.6)])).toEqual([0.2, null, null, 0.8]);
    expect(path([start, frame(0.6, hand("Left", 0.2))])).toEqual([0.2, null]);
  });

  it("gives the hands that were not followed, and skips frames without a time", () => {
    const other = hand("Left", 0.2);
    const out = followHand([frame(0, other, hand("Right", 0.7)), { tS: null, times: null, hands: [] }], "right", false, 1);
    expect(out).toHaveLength(1);
    expect(out[0]!.rest).toEqual([other]);
  });

  it("reads labels the other way round in a mirrored picture", () => {
    expect(followHand([frame(0, hand("Left", 0.3))], "right", true, 1)[0]!.hand).not.toBeNull();
  });
});

describe("mostlyOtherLabel", () => {
  const run = (others: number) =>
    followHand(Array.from({ length: 10 }, (_, i) => frame(i / 10, hand(i > 0 && i <= others ? "Left" : "Right", 0.5))), "right", false, 1);
  it("allows up to 20% of the followed frames", () => {
    expect(mostlyOtherLabel(run(2))).toBe(false);
    expect(mostlyOtherLabel(run(3))).toBe(true);
  });
  it("is false when nothing was followed", () => {
    expect(mostlyOtherLabel([])).toBe(false);
  });
});
