// Test helper: the PDF fonts from disk, and a sample history for the report.
import { readFileSync } from "node:fs";
import type { ReportFonts } from "../app/report";
import type { History } from "../store/types";
import { measured, scan, step } from "./history";

const font = (n: string) => new Uint8Array(readFileSync(new URL(`../../public/fonts/pdf/${n}.ttf`, import.meta.url)));
export const FONTS: ReportFonts = { regular: font("Inter-Regular"), bold: font("Inter-Bold"), mono: font("JetBrainsMono-Regular") };

/** 20 days of scans, every pose, a smaller right-hand tremor after an injection on the 11th. */
export function sampleHistory(): History {
  const scans = Array.from({ length: 20 }, (_, i) => {
    const day = `2026-12-${String(i + 1).padStart(2, "0")}`;
    const r = (i < 10 ? 0.03 : 0.015) * (1 + 0.2 * Math.sin(i));
    const id = `s${i}`;
    return scan(id, `${day}T08:00:00.000Z`, [
      step(id, "fingers_up", "right", `${day}T08:01:00.000Z`, { right: measured(6, r) }),
      step(id, "fingers_up", "left", `${day}T08:02:00.000Z`, { left: measured(5.5, 0.004) }),
      step(id, "arm_out", "right", `${day}T08:03:00.000Z`, { right: measured(6.2, r * 0.8) }),
      step(id, "arm_out", "left", `${day}T08:04:00.000Z`, { left: measured(5.4, 0.003) }),
      step(id, "pointing", "both", `${day}T08:05:00.000Z`, { right: measured(6.1, r * 1.2), left: measured(5.2, 0.005) }),
      step(id, "rest", "right", `${day}T08:06:00.000Z`, { right: measured(4.8, r * 0.3) }),
      step(id, "rest", "left", `${day}T08:07:00.000Z`, { left: measured(4.5, 0.002) }),
    ], { rating: i < 10 ? 6 : 4, comment: i === 3 ? "Slept badly, two coffees" : "" });
  });
  return { scans, series: [], milestones: [{ id: "m", date: "2026-12-11", type: "injection", name: "Botox", dose: "50 U", note: "fingers III-V" }] };
}

