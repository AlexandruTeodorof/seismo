import { describe, expect, it } from "vitest";
import { onGhost } from "../test/hand";
import { GHOST } from "./ghost";
import { checkSimple, orientationOf, placement, placements, planSteps, poseGuide, poseTarget, POSES, SIMPLE, type Pose } from "./poses";
import type { HandLabel } from "./types";

const SIZES = { landscape: [1280, 720], portrait: [720, 1280] } as const;

describe("planSteps", () => {
  it("records fingers up and arm out right then left, fingers pointing together, then rest last (the phone moves for it)", () => {
    expect(planSteps("together").map((s) => `${s.pose}:${s.hand}`)).toEqual([
      "fingers_up:right", "fingers_up:left", "arm_out:right", "arm_out:left", "pointing:both", "rest:right", "rest:left",
    ]);
  });

  it("records fingers pointing one hand at a time when chosen, still before rest", () => {
    expect(planSteps("each").slice(4).map((s) => `${s.pose}:${s.hand}`)).toEqual(["pointing:right", "pointing:left", "rest:right", "rest:left"]);
  });
});

describe("placement", () => {
  it("knows the phone's orientation from the picture", () => {
    expect(orientationOf(1280, 720)).toBe("landscape");
    expect(orientationOf(720, 1280)).toBe("portrait");
  });

  it("puts fingers up where the lab's ghost is when the phone is on its side", () => {
    const p = poseTarget(placement("fingers_up", "right", 1280, 720), 16 / 9);
    expect(p.wristX).toBeCloseTo(GHOST.wristX);
    expect(p.wristY).toBeCloseTo(GHOST.wristY);
    expect(p.handSize).toBeCloseTo(GHOST.handSize);
  });

  for (const [orientation, [w, h]] of Object.entries(SIZES)) {
    for (const pose of POSES) {
      it(`keeps the whole ${pose} ghost inside the picture, ${orientation}`, () => {
        for (const hand of ["right", "left"] as const) {
          const g = onGhost(placement(pose, hand, w, h), w / h).xy;
          for (const v of g) {
            expect(v).toBeGreaterThan(0.01);
            expect(v).toBeLessThan(0.99);
          }
        }
      });
    }
  }

  it("mirrors the left hand", () => {
    const r = placement("pointing", "right", 1280, 720), l = placement("pointing", "left", 1280, 720);
    expect(r.wrist[0]).toBeCloseTo(1 - l.wrist[0]);
    expect(r.knuckle[0]).toBeCloseTo(1 - l.knuckle[0]);
    expect(r.wrist[0]).toBeGreaterThan(0.5); // the right hand is on the right of the mirrored picture
    expect(r.knuckle[0]).toBeLessThan(r.wrist[0]); // pointing at the other hand
  });

  it("draws arm out and rest fingers up, palm side, as the founder chose", () => {
    for (const pose of ["arm_out", "rest"] as const) {
      for (const [w, h] of Object.values(SIZES)) {
        const p = placement(pose, "right", w, h);
        expect(p.knuckle[1]).toBeLessThan(p.wrist[1]);
        expect(p.flip).toBe(true);
      }
    }
  });

  it("centres every ghost on an upright screen (the instructions are at the top)", () => {
    for (const [w, h] of [[720, 1280], [480, 640]] as const) {
      for (const pose of POSES) {
        for (const p of placements({ pose, hand: pose === "pointing" ? "both" : "right" }, w, h)) {
          const tipY = p.wrist[1] + 2.02 * (p.knuckle[1] - p.wrist[1]); // the drawing's longest fingertip
          expect((p.wrist[1] + tipY) / 2).toBeCloseTo(0.5, 6);
        }
      }
    }
  });

  it("gives pose 4 together one ghost per hand", () => {
    expect(placements({ pose: "pointing", hand: "both" }, 720, 1280).map((p) => p.hand)).toEqual(["right", "left"]);
  });
});

describe("checkSimple", () => {
  const [w, h] = SIZES.portrait;
  const aspect = w / h;
  const p = placement("arm_out", "right", w, h);

  it("accepts the hand on its ghost, a little off, bigger or smaller", () => {
    expect(checkSimple([onGhost(p, aspect)], p, aspect)).toBeNull();
    expect(checkSimple([onGhost(p, aspect, { scale: 0.7 })], p, aspect)).toBeNull();
    expect(checkSimple([onGhost(p, aspect, { scale: 1.4 })], p, aspect)).toBeNull();
    expect(checkSimple([onGhost(p, aspect, { dx: 0.05 })], p, aspect)).toBeNull();
  });

  it("says what to change, one thing at a time", () => {
    expect(checkSimple([], p, aspect)).toBe("show");
    expect(checkSimple([onGhost(p, aspect, { label: "left" })], p, aspect)).toBe("use");
    expect(checkSimple([onGhost(p, aspect, { scale: 0.4 })], p, aspect)).toBe("closer");
    expect(checkSimple([onGhost(p, aspect, { scale: 1.8 })], p, aspect)).toBe("back");
    expect(checkSimple([onGhost(p, aspect, { dx: 0.12 })], p, aspect)).toBe("align");
    expect(checkSimple([onGhost(p, aspect, { dy: 0.7 })], p, aspect)).toBe("whole"); // pushed off the bottom;
  });
});

describe("poseGuide", () => {
  const at = (step: { pose: Pose; hand: HandLabel | "both" }, [w, h]: readonly [number, number]) => {
    const hands = placements(step, w, h).map((p) => onGhost(p, w / h));
    return { guide: poseGuide(step, w, h, 0), hands, aspect: w / h };
  };

  for (const [orientation, size] of Object.entries(SIZES)) {
    for (const pose of POSES) {
      it(`starts ${pose} after the hand has stayed on the ghost for ${GHOST.holdS} s, ${orientation}`, () => {
        const { guide, hands, aspect } = at({ pose, hand: "right" }, size);
        expect(guide.update(hands, aspect, 0)).toMatchObject({ matched: true, ready: false, hand: "right" });
        expect(guide.update(hands, aspect, 0.5).ready).toBe(false);
        expect(guide.update(hands, aspect, 1).ready).toBe(true);
      });
    }
  }

  it("uses the full check for pose 1: the back of the hand must face the phone", () => {
    const { guide, aspect } = at({ pose: "fingers_up", hand: "right" }, SIZES.landscape);
    const wrongSide = onGhost(placement("fingers_up", "left", 1280, 720), aspect, { label: "right" });
    expect(guide.update([wrongSide], aspect, 0).hint).not.toBe("hold");
  });

  it("needs both hands for pose 4 together, and says which is missing", () => {
    const { guide, hands, aspect } = at({ pose: "pointing", hand: "both" }, SIZES.landscape);
    expect(guide.update([hands[0]!], aspect, 0)).toMatchObject({ hint: "show", hand: "left", matched: false });
    expect(guide.update(hands, aspect, 0.1)).toMatchObject({ hint: "hold", matched: true });
  });

  it(`offers "start anyway" after ${SIMPLE.forceAfterS} s for poses 2 to 4, ${GHOST.forceAfterS} s for pose 1`, () => {
    const simple = poseGuide({ pose: "rest", hand: "left" }, 1280, 720, 5);
    expect(simple.canForce(5 + SIMPLE.forceAfterS - 0.1)).toBe(false);
    expect(simple.canForce(5 + SIMPLE.forceAfterS)).toBe(true);
    const full = poseGuide({ pose: "fingers_up", hand: "left" }, 1280, 720, 5);
    expect(full.canForce(5 + SIMPLE.forceAfterS)).toBe(false);
    expect(full.canForce(5 + GHOST.forceAfterS)).toBe(true);
  });
});
