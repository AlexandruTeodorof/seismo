// The brand kit's 20 line icons (05_UI_Elements/icons/svg): 24 px grid, 2 px round stroke, currentColor.
import { svg } from "./dom";

/** Circles from the kit written as two arcs, so every icon is one path. */
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const HAND = "M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8M8 13v-2.5a1.5 1.5 0 0 0-3 0V15a6 6 0 0 0 6 6h1a6 6 0 0 0 5.2-3l2.5-4.6a1.5 1.5 0 0 0-2.6-1.5L17 14";

const PATHS = {
  arrow: "M4 12h16M14 6l6 6-6 6",
  backup: "M12 3v11M7.5 9.5 12 14l4.5-4.5M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2",
  camera: "M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" + circle(12, 13, 3.5),
  check: circle(12, 12, 9) + "M8 12.5l2.8 2.8L16 9.5",
  close: "M6 6l12 12M18 6 6 18",
  export: "M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7",
  flag: "M5 21V4M5 4h12l-2.5 4 2.5 4H5",
  "hand-left": HAND,
  "hand-right": HAND,
  history: "M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4v4.5H8M12 7.5V12l3 2",
  info: circle(12, 12, 9) + "M12 11v6M12 7.5v.01",
  language: circle(12, 12, 9) + "M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  "pose-arm-out": "M2.5 10.5H9M2.5 14.5H9M9 9h9.5a3 3 0 0 1 0 6H9ZM13 9v3M16.5 9v3",
  "pose-fingers-pointing": "M3 10h6a2 2 0 0 1 0 4H3M21 10h-6a2 2 0 0 0 0 4h6",
  "pose-fingers-up": "M7 21v-8M7 13V7a1.5 1.5 0 0 1 3 0v5M10 12V4.5a1.5 1.5 0 0 1 3 0V12M13 12V6a1.5 1.5 0 0 1 3 0v15M3 21h18",
  "pose-rest": "M3 19h18M5 15.5a4 4 0 0 1 4-4h8a2 2 0 0 1 0 4Z",
  scan: "M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M10 16v-5a2 2 0 0 1 4 0v5",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9" + circle(15, 7, 2) + circle(9, 17, 2),
  timer: circle(12, 13.5, 7.5) + "M12 9.5v4l2.5 2M9.5 3h5",
  trend: "M4 20h16M4 15l4-4 3 3 5-7 4 3",
} as const;

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

/** A decorative icon; give its button or link the accessible name. */
export function icon(name: IconName, size = 20): SVGSVGElement {
  const path = svg("path", { d: PATHS[name] });
  return svg(
    "svg",
    { viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
    name === "hand-right" ? svg("g", { transform: "translate(24 0) scale(-1 1)" }, path) : path,
  );
}
