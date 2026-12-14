import { ghostPoints } from "../capture/ghost";
import { poseTarget, type Placement } from "../capture/poses";
import type { RawHand } from "../capture/types";
// Shared synthetic open hand in normalised image coords: wrist–middle-MCP distance 0.2 (the hand size).
export type P = [number, number];

export function openHand(): P[] {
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

/** The 42 floats (x0, y0, x1, y1, ...) of a 21-point hand. */
export function handXy(pts: P[]): Float32Array {
  const xy = new Float32Array(42);
  pts.forEach(([x, y], i) => {
    xy[2 * i] = x;
    xy[2 * i + 1] = y;
  });
  return xy;
}

/**
 * A hand lying on its ghost: the lab's ghost shape, turned and stretched like the drawing, then changed by
 * scale (about the ghost's centre) and moved by dx, dy (square units).
 */
export function onGhost(p: Placement, aspect: number, { scale = 1, dx = 0, dy = 0, label = p.hand } = {}): RawHand {
  const t = poseTarget(p, aspect);
  const flat = ghostPoints(p.hand, aspect, t); // fingers straight up from the wrist
  const kx = (1 - p.knuckle[0] - t.wristX) * aspect, ky = p.knuckle[1] - t.wristY;
  const len = Math.hypot(kx, ky);
  const [ux, uy] = [kx / len, ky / len]; // along the hand
  const [vx, vy] = [-uy, ux]; // across
  const cx = kx / 2, cy = ky / 2;
  const xy = new Float32Array(42);
  for (let i = 0; i < 21; i++) {
    const across = (flat[2 * i]! - t.wristX) * aspect * p.width; // square units, sideways from the wrist
    const along = -(flat[2 * i + 1]! - t.wristY); // up the fingers
    let x = across * vx + along * ux;
    let y = across * vy + along * uy;
    x = cx + (x - cx) * scale + dx;
    y = cy + (y - cy) * scale + dy;
    xy[2 * i] = t.wristX + x / aspect;
    xy[2 * i + 1] = t.wristY + y;
  }
  return { label, score: 0.9, xy };
}

