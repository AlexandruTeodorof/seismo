import { describe, it, expect } from "vitest";
import { principalAxis, project, type XY } from "./axis";
import { handSignals, type LandmarkFrame } from "./landmarks";

const along = (p: XY) => project(p, principalAxis(p));
import { handXy, openHand, type P } from "../test/hand";

function frame(tS: number, pts: P[]): LandmarkFrame {
  return { tS, xy: handXy(pts) };
}

describe("handSignals", () => {
  it("returns null with fewer than two detected frames", () => {
    expect(handSignals([])).toBeNull();
    expect(handSignals([frame(0, openHand()), { tS: 0.1, xy: null }])).toBeNull();
  });

  it("hand size is the median wrist–middle-MCP distance and skips undetected frames", () => {
    const frames = [frame(0, openHand()), { tS: 0.1, xy: null }, frame(0.2, openHand()), frame(0.3, openHand())];
    const s = handSignals(frames)!;
    expect(s.handSize).toBeCloseTo(0.2, 6);
    expect(Array.from(s.t)).toEqual([0, 0.2, 0.3]);
  });

  it("tip signal is the tip–wrist motion in hand lengths (shown here along its principal axis, mean removed)", () => {
    const ax = Math.PI / 6;
    const frames: LandmarkFrame[] = [];
    for (let i = 0; i < 120; i++) {
      const p = openHand();
      const a = 0.05 * 0.2 * Math.sin((2 * Math.PI * 5 * i) / 60);
      p[12] = [p[12]![0] + a * Math.cos(ax), p[12]![1] + a * Math.sin(ax)];
      frames.push(frame(i / 60, p));
    }
    const s = handSignals(frames)!;
    const tip = along(s.fingers.middle.tip);
    const max = Math.max(...tip.map(Math.abs));
    expect(max).toBeCloseTo(0.05, 3);
    expect(tip.reduce((a, b) => a + b, 0) / tip.length).toBeCloseTo(0, 9);
    expect(Math.max(...along(s.fingers.index.tip).map(Math.abs))).toBeLessThan(1e-6);
  });

  it("whole-hand translation appears in the wrist signal, not the tip signals", () => {
    const frames: LandmarkFrame[] = [];
    for (let i = 0; i < 120; i++) {
      const d = 0.01 * Math.sin((2 * Math.PI * 5 * i) / 60); // 12 samples per cycle: hits the crest
      frames.push(frame(i / 60, openHand().map(([x, y]) => [x + d, y] as P)));
    }
    const s = handSignals(frames)!;
    expect(Math.max(...along(s.wrist).map(Math.abs))).toBeCloseTo(0.05, 3);
    expect(Math.max(...along(s.fingers.ring.tip).map(Math.abs))).toBeLessThan(1e-5);
  });

  it("flexion is the angle between wrist→MCP and MCP→PIP; thumb uses 1→2 and 2→3", () => {
    const p = openHand();
    const mcp = p[5]!;
    const d: P = [mcp[0] - 0.5, mcp[1] - 0.8];
    p[6] = [mcp[0] - d[1] * 0.4, mcp[1] + d[0] * 0.4]; // rotated 90°
    p[3] = [p[2]![0] + 0.06, p[2]![1] - 0.04]; // perpendicular to 1→2 = (-0.04, -0.06)
    const s = handSignals([frame(0, p), frame(0.1, p)])!;
    expect(s.fingers.index.flexionDeg[0]).toBeCloseTo(90, 4); // Float32 landmarks
    expect(s.fingers.thumb.flexionDeg[0]).toBeCloseTo(90, 4);
    expect(s.fingers.middle.flexionDeg[0]).toBeCloseTo(0, 2);
  });
});
