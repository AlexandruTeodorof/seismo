import { describe, expect, it } from "vitest";
import { toMpHands } from "./landmarker";

const points = (n: number, f: (k: number) => number) =>
  Array.from({ length: 21 }, (_, k) => ({ x: f(k) + n, y: f(k) + n + 1, z: f(k) + n + 2, visibility: 0 }));
const side = (categoryName: string, score: number) => [{ categoryName, score, index: 0, displayName: "" }];

describe("toMpHands", () => {
  it("keeps every hand with its x,y, depth and world points", () => {
    const hands = toMpHands({
      landmarks: [points(0, (k) => k), points(100, (k) => k)],
      worldLandmarks: [points(500, (k) => k), points(600, (k) => k)],
      handedness: [side("Left", 0.75), side("Left", 0.5)],
      handednesses: [],
    });
    expect(hands.map((h) => [h.mpLabel, h.score])).toEqual([["Left", 0.75], ["Left", 0.5]]);
    const h = hands[1]!;
    expect([...h.xy.slice(0, 4)]).toEqual([100, 101, 101, 102]);
    expect([...h.z!.slice(0, 2)]).toEqual([102, 103]);
    expect([...h.world!.slice(0, 6)]).toEqual([600, 601, 602, 601, 602, 603]);
    expect([h.xy.length, h.z!.length, h.world!.length]).toEqual([42, 21, 63]);
  });

  it("gives nothing when no hand is seen", () => {
    expect(toMpHands({ landmarks: [], worldLandmarks: [], handedness: [], handednesses: [] })).toEqual([]);
  });
});
