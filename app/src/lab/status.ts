// Live status for the capture lab: per-hand quality buffers and the status text.
import { handSizeFrac } from "../capture/hands";
import { assessQuality, QUALITY, type Quality, type QualitySample } from "../capture/quality";
import type { CapturedFrame, ClockSource, HandLabel } from "../capture/types";

const LABELS: readonly HandLabel[] = ["left", "right"];

/** Quality samples per hand, trimmed to the last QUALITY.windowS seconds. */
export class HandQualityBuffers {
  private buf: Record<HandLabel, QualitySample[]> = { left: [], right: [] };

  push(f: CapturedFrame, aspect: number): void {
    for (const label of LABELS) {
      const b = this.buf[label];
      if (b.length > 0 && f.tS < b[b.length - 1]!.tS) b.length = 0; // clock restarted
      const h = f.hands.find((x) => x.label === label);
      b.push({ tS: f.tS, detected: !!h, handFrac: h ? handSizeFrac(h.xy, aspect) : null });
      const cutoff = f.tS - QUALITY.windowS;
      let drop = 0;
      while (drop < b.length && b[drop]!.tS < cutoff) drop++;
      if (drop > 0) b.splice(0, drop);
    }
  }

  clear(): void {
    this.buf.left = [];
    this.buf.right = [];
  }

  assess(label: HandLabel, luma: number | null): Quality {
    return assessQuality(this.buf[label], luma);
  }
}

export interface StatusSnapshot {
  source: string;
  videoW: number;
  videoH: number;
  delegate: string;
  clock: ClockSource;
  fellBack: boolean;
  reportedFps: number | null;
  cameraFps: number;
  cameraFromCallbacks: boolean; // true when the browser gives no presentedFrames
  inferenceFps: number;
  luma: number | null;
  left: Quality;
  right: Quality;
  step: string;
}

const f1 = (v: number | null) => (v === null ? "-" : v.toFixed(1));

function handLine(label: string, q: Quality): string {
  const frac = q.handFrac === null ? "-" : q.handFrac.toFixed(3);
  const issues = q.issues.length > 0 ? q.issues.join(", ") : "-";
  return `${label.padEnd(6)} ${q.level.padEnd(5)} handFrac ${frac.padEnd(6)} fps ${f1(q.effectiveFps).padEnd(5)} issues: ${issues}`;
}

export function formatStatus(s: StatusSnapshot): string {
  return [
    `source: ${s.source}   video: ${s.videoW}x${s.videoH}`,
    `delegate: ${s.delegate}   clock: ${s.clock}   fellBack: ${s.fellBack ? "yes" : "no"}`,
    `fps: reported ${f1(s.reportedFps)} | camera ${f1(s.cameraFps)}${s.cameraFromCallbacks ? " (callbacks)" : ""} | inference ${f1(s.inferenceFps)}`,
    `luma: ${s.luma === null ? "-" : s.luma.toFixed(0)}`,
    handLine("left:", s.left),
    handLine("right:", s.right),
    `step: ${s.step}`,
  ].join("\n");
}
