import { HandLandmarker } from "@mediapipe/tasks-vision";
import type { RawHand } from "./types";

const COLORS = { left: "#ffd23f", right: "#2ee6d6" } as const;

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
  }
  if (countdown !== null) {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(-1, 1); // canvas is mirrored by CSS; keep text readable
    ctx.font = `bold ${Math.round(h / 3)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(4, h / 60);
    ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.strokeText(countdown, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(countdown, 0, 0);
    ctx.restore();
  }
}
