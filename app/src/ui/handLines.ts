// The tracking lines: the hands the camera finds, drawn over the mirrored picture (right hand mint, left hand ice).
// A canvas the size of the picture; CSS mirrors it like the video (.sm-hand-lines).
import { drawOverlay } from "../capture/overlay";
import type { RawHand } from "../capture/types";
import { h } from "./dom";

export function handLines() {
  const el = h("canvas", { class: "sm-hand-lines", "aria-hidden": "true" }) as HTMLCanvasElement;
  const ctx = el.getContext("2d");
  return {
    el,
    /** Draws the hands (unmirrored image coordinates, 0 to 1) on a picture w x h; no hands clears it. */
    draw(hands: RawHand[], w: number, h: number): void {
      if (!ctx) return;
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      drawOverlay(ctx, hands, "mirror", null);
    },
    /** Wipes the lines; needs no picture size (the camera may be gone). */
    clear(): void {
      ctx?.clearRect(0, 0, el.width, el.height);
    },
  };
}
