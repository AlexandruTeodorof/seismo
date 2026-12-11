// Draws the ghost hand (canvas only; the pose itself is in ghost.ts).
import { ghostPoints, ownViewPoints } from "./ghost";
import type { HandLabel } from "./types";

type Pt = readonly [number, number];
const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const COLORS = { waiting: "#ffffff", matched: "#39d98a" } as const;

/** One flat hand-and-arm silhouette, so overlapping parts do not look darker. */
function silhouette(w: number, h: number, pts: Pt[], armTo: Pt, size: number, color: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineCap = ctx.lineJoin = "round";
  const line = (path: Pt[], width: number) => {
    ctx.lineWidth = width;
    ctx.beginPath();
    path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  const at = (ids: number[]) => ids.map((i) => pts[i]!);
  line([pts[0]!, armTo], size * 0.55);
  const palm = at([0, 1, 5, 9, 13, 17]);
  line([...palm, palm[0]!], size * 0.3);
  ctx.beginPath();
  palm.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.fill();
  for (const f of FINGERS) line(at(f), size * (f[0] === 1 ? 0.28 : 0.23));
  return c;
}

// The last ghost drawn: redrawing it on every frame would slow the tracking.
let cached: { key: string; img: HTMLCanvasElement } | null = null;

/** The ghost over the camera picture (the canvas is mirrored by CSS, like the video). */
export function drawGhost(ctx: CanvasRenderingContext2D, hand: HandLabel, matched: boolean): void {
  const { width: w, height: h } = ctx.canvas;
  if (!w || !h) return;
  const key = `${hand} ${matched} ${w}x${h}`;
  if (cached?.key !== key) {
    const g = ghostPoints(hand, w / h);
    const pts: Pt[] = Array.from({ length: 21 }, (_, i) => [g[2 * i]! * w, g[2 * i + 1]! * h]);
    const size = Math.hypot(pts[9]![0] - pts[0]![0], pts[9]![1] - pts[0]![1]);
    cached = { key, img: silhouette(w, h, pts, [pts[0]![0], -size], size, COLORS[matched ? "matched" : "waiting"]) };
  }
  ctx.save();
  ctx.globalAlpha = matched ? 0.75 : 0.4;
  ctx.drawImage(cached.img, 0, 0);
  ctx.restore();
}

/** While measuring: no live picture, only the still ghost. */
export function drawGhostOnly(ctx: CanvasRenderingContext2D, hand: HandLabel): void {
  ctx.fillStyle = "#101418";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawGhost(ctx, hand, true);
}

/** Small picture of the pose through the user's own eyes: arm out, phone ahead. Not mirrored. */
export function drawOwnView(canvas: HTMLCanvasElement, hand: HandLabel): void {
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  ctx.fillStyle = "#101418";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#8a93a0"; // the phone, sideways
  ctx.fillRect(w * 0.3, h * 0.04, w * 0.4, h * 0.2);
  ctx.fillStyle = "#26303a";
  ctx.fillRect(w * 0.33, h * 0.06, w * 0.34, h * 0.16);
  const size = h * 0.24;
  const pts: Pt[] = ownViewPoints(hand).map(([x, y]) => [w / 2 + x * size, h * 0.84 + y * size]);
  ctx.drawImage(silhouette(w, h, pts, [w / 2, h + size], size, "#e8c9a8"), 0, 0);
}
