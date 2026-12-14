// The Seismo wordmark (brand kit 01_Logo/SVG). Artwork: never redraw, stretch or recolour beyond the two tones.
import { svg } from "./dom";

const LETTERS =
  "M43.5,11 H19.5 A19.5,19.5 0 0 0 19.5,50 H27.5 A19.5,19.5 0 0 1 27.5,89 H3.5 M119.0,11 H81.0 V89 H119.0 M81.0,50 H112.0 M274.5,11 H250.5 A19.5,19.5 0 0 0 250.5,50 H258.5 A19.5,19.5 0 0 1 258.5,89 H234.5 M312.0,89 V11 L351.0,62 L390.0,11 V89 M502.0,50 A39,39 0 1 1 424.0,50 A39,39 0 1 1 502.0,50 Z";
const VIEW = { x: -8, y: 3, w: 520, h: 94 };
const MIN_WIDTH = 120; // brand minimum on screen

/** On dark: white letters, mint I; on light: night letters, deep mint I. */
export function wordmark({ tone = "on-dark", height = 22 }: { tone?: "on-dark" | "on-light"; height?: number } = {}): SVGSVGElement {
  const light = tone === "on-light";
  const ink = light ? "#0A0F12" : "#FFFFFF";
  const acc = light ? "#087A5C" : "#49E2B4";
  const width = Math.max(MIN_WIDTH, Math.round((height * VIEW.w) / VIEW.h));
  return svg(
    "svg",
    { viewBox: `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`, width, height: Math.round((width * VIEW.h) / VIEW.w), role: "img", "aria-label": "Seismo" },
    svg(
      "g",
      { fill: "none", stroke: ink, "stroke-width": 15, "stroke-linecap": "round", "stroke-linejoin": "round" },
      svg("path", { d: LETTERS }),
      svg("path", { d: "M175.0,11 V89", stroke: acc }),
      svg("path", { d: "M158.0,22 V78 M192.0,22 V78", stroke: acc, "stroke-width": 6.3, opacity: 0.62 }),
      svg("path", { d: "M145.0,32 V68 M205.0,32 V68", stroke: acc, "stroke-width": 3.6, opacity: 0.36 }),
    ),
  );
}
