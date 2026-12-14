import { describe, expect, it } from "vitest";
import { handXy, openHand } from "../test/hand";
import { testMeta } from "../test/meta";
import { analyzeSession } from "./analyzeSession";
import { FRAMING_TOLERANCE, measureFraming, sameFraming } from "./framing";
import { Recorder } from "./session";
import type { CapturedFrame } from "./types";

const ASPECT = 16 / 9;
/** 30 s at 30 fps of the open hand, its size multiplied by k. */
const frames = (k = 1, from = 0): CapturedFrame[] =>
  Array.from({ length: 900 }, (_, i) => {
    const xy = handXy(openHand().map(([x, y]) => [0.5 + (x - 0.5) * k, 0.8 + (y - 0.8) * k]));
    return { tS: from + i / 30, hands: [{ label: "right" as const, score: 0.9, xy }] };
  });

describe("measureFraming", () => {
  it("gives the hand's size and palm shape", () => {
    const f = measureFraming(frames(), "right", ASPECT)!;
    expect(f.size).toBeCloseTo(0.2, 3); // the test hand: wrist (0.5, 0.8) to middle knuckle (0.5, 0.6)
    const span = Math.hypot((0.61 - 0.44) * ASPECT, 0.65 - 0.62);
    expect(f.palm).toBeCloseTo(span / 0.2, 3);
  });

  it("only looks inside the comparison window, and needs enough of the hand", () => {
    expect(measureFraming(frames(1, 40), "right", ASPECT)).toBeNull();
    expect(measureFraming(frames(), "left", ASPECT)).toBeNull();
  });

  it("leaves out frames where part of the hand is outside the picture", () => {
    const fs = frames();
    const big = frames(3); // goes off the picture
    const mixed = fs.map((f, i) => (i % 3 === 0 ? big[i]! : f));
    expect(measureFraming(mixed, "right", ASPECT)!.size).toBeCloseTo(0.2, 3);
  });
});

describe("sameFraming", () => {
  const ref = { size: 0.2, palm: 0.8 };
  it(`allows ${FRAMING_TOLERANCE * 100}% either way, on both values`, () => {
    expect(sameFraming({ size: 0.235, palm: 0.65 }, ref)).toBe(true);
    expect(sameFraming({ size: 0.25, palm: 0.8 }, ref)).toBe(false);
    expect(sameFraming({ size: 0.2, palm: 0.6 }, ref)).toBe(false);
  });
});

describe("analyzeSession framing", () => {
  const record = (guide?: "right") => {
    const rec = new Recorder({ ...testMeta(), guide });
    for (const f of frames()) rec.push({ tS: f.tS, times: null, hands: [{ mpLabel: "Right", score: 0.9, xy: f.hands[0]!.xy }] });
    return rec.finish();
  };

  it("is the same whether the hand was asked for or not", () => {
    const a = analyzeSession(record("right")).framing;
    expect(a.right!.size).toBeCloseTo(0.2, 3);
    expect(a.left).toBeNull();
    expect(analyzeSession(record()).framing).toEqual(a);
  });
});
