// Draws the ghost hand (canvas only; the pose itself is in ghost.ts).
import { ghostPoints } from "./ghost";
import type { HandLabel } from "./types";

type Pt = readonly [number, number];
const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const COLORS = { waiting: "#ffffff", matched: { right: "#49E2B4", left: "#9CCBFF" } } as const; // brand: the hand's colour once in place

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

// Both colours of the current ghost: redrawing on every frame, or whenever the match flickers, would slow the tracking.
let cacheKey = "";
let cached: { waiting: HTMLCanvasElement; matched: HTMLCanvasElement } | null = null;

/** The ghost over the camera picture (the canvas is mirrored by CSS, like the video). */
export function drawGhost(ctx: CanvasRenderingContext2D, hand: HandLabel, matched: boolean): void {
  const { width: w, height: h } = ctx.canvas;
  if (!w || !h) return;
  const key = `${hand} ${w}x${h}`;
  if (!cached || cacheKey !== key) {
    const g = ghostPoints(hand, w / h);
    const pts: Pt[] = Array.from({ length: 21 }, (_, i) => [g[2 * i]! * w, g[2 * i + 1]! * h]);
    const size = Math.hypot(pts[9]![0] - pts[0]![0], pts[9]![1] - pts[0]![1]);
    const make = (color: string) => silhouette(w, h, pts, [pts[0]![0], h + size], size, color);
    cached = { waiting: make(COLORS.waiting), matched: make(COLORS.matched[hand]) };
    cacheKey = key;
  }
  ctx.save();
  ctx.globalAlpha = matched ? 0.75 : 0.4;
  ctx.drawImage(matched ? cached.matched : cached.waiting, 0, 0);
  ctx.restore();
}
