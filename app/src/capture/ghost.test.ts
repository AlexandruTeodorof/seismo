import { describe, expect, it } from "vitest";
import { checkPose, GHOST, ghostPoints, GUIDE_TEXT, PositionGuide, type GuideHint } from "./ghost";
import type { HandLabel, RawHand } from "./types";

const ASPECT = 16 / 9;
/** A hand posed exactly like the ghost, then changed by f(dx, dy) (square units from the wrist). */
const posed = (
  hand: HandLabel,
  f: (dx: number, dy: number, i: number) => [number, number] = (x, y) => [x, y],
  label: HandLabel = hand,
  aspect = ASPECT,
): RawHand => {
  const g = ghostPoints(hand, aspect);
  const xy = new Float32Array(42);
  for (let i = 0; i < 21; i++) {
    const [dx, dy] = f((g[2 * i]! - g[0]!) * aspect, g[2 * i + 1]! - g[1]!, i);
    xy[2 * i] = g[0]! + dx / aspect;
    xy[2 * i + 1] = g[1]! + dy;
  }
  return { label, score: 0.9, xy };
};

describe("ghostPoints", () => {
  for (const aspect of [16 / 9, 9 / 16]) {
    it(`fits inside the picture at aspect ${aspect.toFixed(2)}`, () => {
      for (const hand of ["left", "right"] as const) {
        for (const v of ghostPoints(hand, aspect)) {
          expect(v).toBeGreaterThan(0.02);
          expect(v).toBeLessThan(0.98);
        }
      }
    });
  }

  it("points the fingers up, with the right thumb to the right on the mirrored screen", () => {
    const g = ghostPoints("right", ASPECT);
    expect(g[25]!).toBeLessThan(g[1]!); // middle tip above the wrist
    expect(g[8]!).toBeLessThan(g[40]!); // unmirrored: thumb left of the little finger
    expect(ghostPoints("left", ASPECT)[8]!).toBeGreaterThan(0.5);
  });
});

describe("checkPose", () => {
  for (const hand of ["left", "right"] as const) {
    it(`accepts a ${hand} hand on the ghost, in both orientations`, () => {
      expect(checkPose([posed(hand)], hand, 16 / 9)).toBeNull();
      expect(checkPose([posed(hand, undefined, hand, 9 / 16)], hand, 9 / 16)).toBeNull();
    });
  }

  const cases: [string, RawHand[], GuideHint][] = [
    ["no hand", [], "show"],
    ["only the other hand", [posed("left")], "use"],
    ["palm towards the phone", [posed("right", (x, y) => [-x, y])], "palm"],
    ["fingers down", [posed("right", (x, y) => [-x, -y])], "point"],
    ["fingers sideways", [posed("right", (x, y) => [y, -x])], "point"],
    ["too small", [posed("right", (x, y) => [x * 0.6, y * 0.6])], "closer"],
    ["too big", [posed("right", (x, y) => [x * 1.5, y * 1.5])], "back"],
    ["off to the side", [posed("right", (x, y) => [x + GHOST.handSize * 0.6, y])], "align"],
    ["fingers together", [posed("right", (x, y, i) => [i > 5 && i !== 9 && i !== 13 && i !== 17 ? x * 0.3 : x, y])], "spread"],
  ];
  for (const [name, hands, hint] of cases) {
    it(`${name}: ${hint}`, () => expect(checkPose(hands, "right", ASPECT)).toBe(hint));
  }

  it("ignores a second hand when the expected one matches", () => {
    expect(checkPose([posed("left"), posed("right")], "right", ASPECT)).toBeNull();
  });
});

describe("PositionGuide", () => {
  const ok = [posed("right")];

  it("is ready after 1 s of matching, and not before", () => {
    const g = new PositionGuide("right", 0);
    for (let t = 0; t < 1; t += 0.1) expect(g.update(ok, ASPECT, t)).toEqual({ hint: "hold", matched: true, ready: false });
    expect(g.update(ok, ASPECT, 1.01).ready).toBe(true);
  });

  it("starts the second again when the hand moves away", () => {
    const g = new PositionGuide("right", 0);
    for (let t = 0; t < 0.9; t += 0.1) g.update(ok, ASPECT, t);
    expect(g.update([], ASPECT, 0.9)).toEqual({ hint: "show", matched: false, ready: false });
    expect(g.update(ok, ASPECT, 1.0).ready).toBe(false);
    expect(g.update(ok, ASPECT, 1.4).ready).toBe(false);
  });

  it("does not count time while frames are stopped", () => {
    const g = new PositionGuide("right", 0);
    g.update(ok, ASPECT, 0);
    expect(g.update(ok, ASPECT, 3).ready).toBe(false);
  });

  it("offers to start anyway after 20 s", () => {
    const g = new PositionGuide("right", 100);
    expect(g.canForce(119.9)).toBe(false);
    expect(g.canForce(120)).toBe(true);
  });
});

describe("GUIDE_TEXT", () => {
  it("has every hint for both hands in both languages, with comma-below diacritics", () => {
    for (const lang of ["ro", "en"] as const) {
      for (const hint of Object.keys(GUIDE_TEXT.en) as GuideHint[]) {
        for (const hand of ["left", "right"] as const) {
          const text = GUIDE_TEXT[lang][hint](hand);
          expect(text.length).toBeGreaterThan(0);
          expect(text).not.toMatch(/[şţ]/);
        }
      }
    }
    expect(GUIDE_TEXT.en.use("left")).toBe("Use your left hand");
    expect(GUIDE_TEXT.ro.show("right")).toBe("Arătați mâna dreaptă");
    expect(GUIDE_TEXT.ro.use("left")).toBe("Folosiți mâna stângă");
  });
});

describe("a hand partly out of the picture", () => {
  for (const hand of ["left", "right"] as const) {
    it(`is not accepted in portrait (${hand})`, () => {
      const big = posed(hand, (x, y) => [1.3 * x, 1.3 * y], hand, 9 / 16);
      expect(Array.from(big.xy).some((v) => v < 0 || v > 1)).toBe(true);
      expect(checkPose([big], hand, 9 / 16)).toBe("whole");
      expect(checkPose([posed(hand, undefined, hand, 9 / 16)], hand, 9 / 16)).toBeNull();
    });
  }
});
