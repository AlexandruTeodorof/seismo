import { describe, it, expect } from "vitest";
import { handSignals, type LandmarkFrame } from "./landmarks";

// Fixed open hand in normalised image coords: wrist–middle-MCP distance 0.2 (the hand size).
type P = [number, number];
function openHand(): P[] {
  const w: P = [0.5, 0.8];
  const pts: P[] = new Array(21);
  pts[0] = w;
  const along = (from: P, dir: P, k: number): P => [from[0] + dir[0] * k, from[1] + dir[1] * k];
  for (const [mcpIdx, mcp] of [[5, [0.44, 0.62]], [9, [0.5, 0.6]], [13, [0.56, 0.62]], [17, [0.61, 0.65]]] as [number, P][]) {
    const d: P = [mcp[0] - w[0], mcp[1] - w[1]];
    pts[mcpIdx] = mcp;
    for (let k = 1; k <= 3; k++) pts[mcpIdx + k] = along(mcp, d, 0.3 * k);
  }
  pts[1] = [0.44, 0.76];
  const td: P = [-0.04, -0.06];
  for (let k = 2; k <= 4; k++) pts[k] = along(pts[1], td, k - 1);
  return pts;
}

function frame(tS: number, pts: P[]): LandmarkFrame {
  const xy = new Float32Array(42);
  pts.forEach(([x, y], i) => {
    xy[2 * i] = x;
    xy[2 * i + 1] = y;
  });
  return { tS, xy };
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

  it("tip signal is the tip–wrist motion along its principal axis, in hand lengths, mean removed", () => {
    const ax = Math.PI / 6;
    const frames: LandmarkFrame[] = [];
    for (let i = 0; i < 120; i++) {
      const p = openHand();
      const a = 0.05 * 0.2 * Math.sin((2 * Math.PI * 5 * i) / 60);
      p[12] = [p[12]![0] + a * Math.cos(ax), p[12]![1] + a * Math.sin(ax)];
      frames.push(frame(i / 60, p));
    }
    const s = handSignals(frames)!;
    const tip = s.fingers.middle.tip;
    const max = Math.max(...tip.map(Math.abs));
    expect(max).toBeCloseTo(0.05, 3);
    expect(tip.reduce((a, b) => a + b, 0) / tip.length).toBeCloseTo(0, 9);
    expect(Math.max(...s.fingers.index.tip.map(Math.abs))).toBeLessThan(1e-6);
  });

  it("whole-hand translation appears in the wrist signal, not the tip signals", () => {
    const frames: LandmarkFrame[] = [];
    for (let i = 0; i < 120; i++) {
      const d = 0.01 * Math.sin((2 * Math.PI * 5 * i) / 60); // 12 samples per cycle: hits the crest
      frames.push(frame(i / 60, openHand().map(([x, y]) => [x + d, y] as P)));
    }
    const s = handSignals(frames)!;
    expect(Math.max(...s.wrist.map(Math.abs))).toBeCloseTo(0.05, 3);
    expect(Math.max(...s.fingers.ring.tip.map(Math.abs))).toBeLessThan(1e-5);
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
