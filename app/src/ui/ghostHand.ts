// The ghost hand, style A (glass): one continuous outline with soft shading inside.
// Drawn as SVG over the camera picture. White while waiting, the hand's colour (mint or ice) once the hand is in place.
import { placements, type Placement, type PlannedStep } from "../capture/poses";
import type { HandLabel } from "../capture/types";
import { h, svg } from "./dom";

/** A right hand, back towards the camera, fingers up, as seen on the mirrored picture (thumb on the right). */
const OUTLINE =
  "M43.1 159.4 L33.1 83.4 A11 11 0 0 1 54.9 80.6 L64.9 156.6 Q67.5 162 69.5 150.5 L65.5 42.5 A12.5 12.5 0 0 1 90.5 41.5 L94.5 149.5 Q97 155 99 148 L99 28 A13 13 0 0 1 125 28 L125 148 Q126.5 154 128 149.1 L136 47.1 A12 12 0 0 1 160 48.9 L152 150.9 Q154 170 160 177 L174.5 146 A13 13 0 0 1 197.5 158 L176 212 C167 240 149 259 142 280 L144 330 L66 330 L68 280 C60 250 48 205 43.1 159.4 Z";

/** The drawing's box and two points, for placing it over the pose the app checks (wrist to middle knuckle = hand size). */
export const GHOST_SVG = { width: 200, height: 300, wrist: [105, 268], middleKnuckle: [112, 148] } as const;

const HIGHLIGHTS = ["M53 150 L45 90", "M81 142 L78 50", "M111 140 L111 36", "M139 142 L147 56", "M170 196 L184 158"];
const KNUCKLES = [[55, 160, 8, 5], [82, 153, 9, 5.5], [112, 151, 9.5, 5.5], [141, 154, 9, 5.5]] as const;
const NAILS = [
  [38, 80, 13, 15, 6, -7.5], [70.5, 38, 15, 17, 7, -2], [104.5, 25, 15, 17, 7, 0], [141, 44, 14, 16, 6.5, 4.5], [179, 141, 14, 16, 6.5, 27.5],
] as const;
const CREASES =
  "M41 113 Q47.5 116 53 112.5 M43.5 136 Q50 139 56.5 135.5 M71 82 Q78.5 86 86 82 M72.5 114 Q80 118 88 114 M104 70 Q112 74 120 70 M104 105 Q112 109 120 105 M140 88 Q147 92 154 89 M137.5 117 Q144.5 121 151.5 118 M174 186 Q180 191 186 189";

let nextId = 0;

/** All colours are currentColor at some opacity, so the state is one CSS colour. */
export function ghostHand(hand: HandLabel, matched = false) {
  const id = `sm-ghost-${nextId++}`;
  const c = (opacity: number) => ({ "stop-color": "currentColor", "stop-opacity": opacity });
  const el = svg(
    "svg",
    { class: "sm-ghost", viewBox: `0 0 ${GHOST_SVG.width} ${GHOST_SVG.height}`, "aria-hidden": "true", overflow: "visible" },
    svg("defs", null,
      svg("radialGradient", { id: `${id}-skin`, cx: 0.5, cy: 0.42, r: 0.7 },
        svg("stop", { offset: 0, ...c(0.42) }), svg("stop", { offset: 0.65, ...c(0.26) }), svg("stop", { offset: 1, ...c(0.14) })),
      svg("filter", { id: `${id}-blur`, x: "-20%", y: "-20%", width: "140%", height: "140%" }, svg("feGaussianBlur", { stdDeviation: 3.2 })),
      svg("filter", { id: `${id}-soft`, x: "-20%", y: "-20%", width: "140%", height: "140%" }, svg("feGaussianBlur", { stdDeviation: 1.4 })),
      svg("clipPath", { id: `${id}-clip` }, svg("path", { d: OUTLINE })),
    ),
    svg("g", { "clip-path": `url(#${id}-clip)` },
      svg("rect", { width: 200, height: 330, fill: `url(#${id}-skin)` }),
      svg("path", { d: OUTLINE, fill: "none", stroke: "rgba(0,0,0,0.22)", "stroke-width": 12, filter: `url(#${id}-blur)` }),
      svg("g", { stroke: "currentColor", "stroke-opacity": 0.45, "stroke-linecap": "round", fill: "none", filter: `url(#${id}-blur)` },
        ...HIGHLIGHTS.map((d) => svg("path", { d, "stroke-width": 8 })),
        svg("path", { d: "M80 185 Q108 175 138 188", "stroke-width": 18, opacity: 0.4 })),
      svg("g", { fill: "currentColor", "fill-opacity": 0.45, filter: `url(#${id}-soft)` },
        ...KNUCKLES.map(([cx, cy, rx, ry]) => svg("ellipse", { cx, cy, rx, ry }))),
      svg("g", { fill: "currentColor", "fill-opacity": 0.28, filter: `url(#${id}-soft)` },
        ...NAILS.map(([x, y, w, hh, r, a]) => svg("rect", { x, y, width: w, height: hh, rx: r, transform: `rotate(${a} ${x + w / 2} ${y + hh / 2})` }))),
      svg("path", { d: CREASES, fill: "none", stroke: "currentColor", "stroke-opacity": 0.45, "stroke-width": 1.1, "stroke-linecap": "round" }),
    ),
    svg("path", { d: OUTLINE, fill: "none", stroke: "currentColor", "stroke-opacity": 0.92, "stroke-width": 1.3, "stroke-linejoin": "round" }),
  );
  el.style.opacity = "0.94";
  const setMatched = (m: boolean) => {
    el.style.color = m ? `var(--sm-${hand})` : "#ffffff";
  };
  // the drawing is a right hand; the left is its mirror image
  el.style.transform = hand === "left" ? "scaleX(-1)" : "";
  setMatched(matched);
  return { el, setMatched };
}

/**
 * The CSS matrix that puts the drawing over a placement on a stage w x h px: its wrist and middle knuckle on the
 * placement's, stretched across by the placement's width, mirrored for the left hand and for a flipped pose.
 */
export function ghostMatrix(p: Placement, w: number, h: number): [number, number, number, number, number, number] {
  const [wx, wy] = GHOST_SVG.wrist, [kx, ky] = GHOST_SVG.middleKnuckle;
  const ax = kx - wx, ay = ky - wy, la = Math.hypot(ax, ay);
  const bx = (p.knuckle[0] - p.wrist[0]) * w, by = (p.knuckle[1] - p.wrist[1]) * h, lb = Math.hypot(bx, by);
  const ua = [ax / la, ay / la], na = [-ua[1]!, ua[0]!]; // along and across the drawing
  const ub = [bx / lb, by / lb], nb = [-ub[1]!, ub[0]!]; // and the placement
  const s = lb / la;
  const k = s * p.width * ((p.hand === "left") !== p.flip ? -1 : 1);
  const m11 = s * ub[0]! * ua[0]! + k * nb[0]! * na[0]!;
  const m12 = s * ub[0]! * ua[1]! + k * nb[0]! * na[1]!;
  const m21 = s * ub[1]! * ua[0]! + k * nb[1]! * na[0]!;
  const m22 = s * ub[1]! * ua[1]! + k * nb[1]! * na[1]!;
  const tx = p.wrist[0] * w - (m11 * wx + m12 * wy);
  const ty = p.wrist[1] * h - (m21 * wx + m22 * wy);
  return [m11, m21, m12, m22, tx, ty];
}

/** Puts a ghost (from ghostHand) over its placement, on a stage w x h px (the picture as shown). */
export function placeGhost(el: SVGSVGElement, p: Placement, w: number, h: number): void {
  el.style.left = "0";
  el.style.top = "0";
  el.style.width = `${GHOST_SVG.width}px`;
  el.style.height = `${GHOST_SVG.height}px`;
  el.style.transformOrigin = "0 0";
  el.style.transform = `matrix(${ghostMatrix(p, w, h).map((v) => +v.toFixed(4)).join(",")})`;
}

/** A small picture of a step's pose, through the user's eyes: its ghosts on a dark tile. */
export function poseTile(step: PlannedStep, size = 52): HTMLDivElement {
  const tile = h("div", { class: "sm-pose-tile", style: `width:${size}px;height:${size}px`, "aria-hidden": "true" });
  for (const p of placements(step, size, size)) {
    const g = ghostHand(p.hand).el;
    placeGhost(g, p, size, size);
    tile.append(g);
  }
  return tile;
}
