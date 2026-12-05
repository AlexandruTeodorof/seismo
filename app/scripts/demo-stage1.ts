// Stage 1 demo: run synthetic hands through analyzeHand and print a compact table.
// Usage: cd app && npx tsx scripts/demo-stage1.ts
import { analyzeHand } from "../src/dsp/analyze";
import type { LandmarkFrame } from "../src/dsp/landmarks";
import { chirpByWindow, injectJerks, sine, type Sig } from "../src/dsp/synth";

// Fixed open hand in normalised image coords: wrist to middle MCP distance 0.2 (the hand size).
type P = [number, number];
const HAND = 0.2;
function openHand(): P[] {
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

/** Frames whose middle fingertip (landmark 12) is displaced along a 30 degree axis by `sig`. */
function record(sig: Sig): LandmarkFrame[] {
  return Array.from(sig.t, (tS, i) => {
    const p = openHand();
    const a = sig.x[i]!;
    p[12] = [p[12]![0] + a * Math.cos(Math.PI / 6), p[12]![1] + a * Math.sin(Math.PI / 6)];
    const xy = new Float32Array(42);
    p.forEach(([x, y], k) => {
      xy[2 * k] = x;
      xy[2 * k + 1] = y;
    });
    return { tS, xy };
  });
}

const AMP = 0.05 * HAND;
const regular = (fps: number) => sine({ hz: 5, amp: AMP, durationS: 30, fps });
const variable = injectJerks(
  chirpByWindow({ hzPerSecond: (t) => 5 + Math.sin((2 * Math.PI * t) / 10), amp: AMP, durationS: 30, fps: 60 }),
  { timesS: [5, 10, 15, 20, 25], amp: 3 * AMP, durationMs: 60 },
);
const holed = record(regular(60)).map((f, i) => (i % 20 < 3 ? { tS: f.tS, xy: null } : f));

const cases: [string, LandmarkFrame[]][] = [
  ["5 Hz regular", record(regular(60))],
  ["4-6 Hz variable + jerks", record(variable)],
  ["5 Hz regular, 24 fps", record(regular(24))],
  ["15% frames missing", holed],
];

const rows = cases.map(([name, frames]) => {
  const r = analyzeHand(frames);
  if ("reason" in r) return [name, "-", "-", "-", "-", "-", "-", r.reason];
  const m = r.fingers.middle.tip!;
  return [
    name,
    r.sourceFps.toFixed(0),
    m.peakHz.toFixed(2),
    m.regularity.toFixed(2),
    m.variability ? m.variability.sdHz.toFixed(2) : "-",
    m.tsi === null ? "-" : m.tsi.toFixed(2),
    m.jerksPerMin.toFixed(1),
    "",
  ];
});
const head = ["case", "fps", "peakHz", "regularity", "sdHz", "TSI", "jerks/min", "insufficient"];
const w = head.map((h, c) => Math.max(h.length, ...rows.map((r) => r[c]!.length)));
const line = (r: string[]) => r.map((s, c) => s.padEnd(w[c]!)).join("  ").trimEnd();
console.log([line(head), line(w.map((n) => "-".repeat(n))), ...rows.map(line)].join("\n"));
