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
