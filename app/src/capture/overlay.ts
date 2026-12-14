import { HandLandmarker } from "@mediapipe/tasks-vision";
import type { RawHand } from "./types";

const COLORS = { left: "#9CCBFF", right: "#49E2B4" } as const; // brand: left hand ice, right hand mint
const TAGS = { left: "L", right: "R" } as const; // the user's own hand

/** Draws text centred at (x, y), un-mirrored: the canvas is mirrored by CSS. */
function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, fill: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(-1, 1);
  ctx.font = `bold ${Math.round(px)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(3, px / 20);
  ctx.strokeStyle = "rgba(0,0,0,0.7)";
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  hands: RawHand[],
  mode: "mirror" | "outline",
  countdown: string | null,
): void {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  if (mode === "outline") {
    ctx.fillStyle = "#101418";
    ctx.fillRect(0, 0, w, h);
  }
  const lw = Math.max(2, w / 320);
  for (const hand of hands) {
    const color = COLORS[hand.label];
    const p = hand.xy;
    const X = (i: number) => (p[2 * i] ?? 0) * w;
    const Y = (i: number) => (p[2 * i + 1] ?? 0) * h;
    // dark halo under the colour for contrast on bright video
    for (const [stroke, width] of [["rgba(0,0,0,0.6)", lw * 2], [color, lw]] as const) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const c of HandLandmarker.HAND_CONNECTIONS) {
        ctx.moveTo(X(c.start), Y(c.start));
        ctx.lineTo(X(c.end), Y(c.end));
      }
      ctx.stroke();
    }
    ctx.fillStyle = color;
    for (let i = 0; i < p.length / 2; i++) {
      ctx.beginPath();
      ctx.arc(X(i), Y(i), lw * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // "L"/"R" just below the wrist (landmark 0)
    const px = h / 16;
    drawText(ctx, TAGS[hand.label], X(0), Math.min(Y(0) + px, h - px / 2), px, color);
  }
  if (countdown !== null) drawText(ctx, countdown, w / 2, h / 2, h / 3, "#ffffff");
}
