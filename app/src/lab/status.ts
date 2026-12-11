// Live status for the capture lab: per-hand quality buffers and the status text.
import { handSizeFrac, isWhole } from "../capture/hands";
import { assessQuality, QUALITY, type Quality, type QualitySample } from "../capture/quality";
import type { CapturedFrame, ClockSource, HandLabel } from "../capture/types";

const LABELS: readonly HandLabel[] = ["left", "right"];

/**
 * Quality samples per hand, trimmed to the last QUALITY.windowS seconds.
 * Samples are on the frame clock (tS); wallS (seconds of performance.now()) maps the
 * current time onto it so a stopped stream shows as "no_frames" instead of freezing.
 */
export class HandQualityBuffers {
  private buf: Record<HandLabel, QualitySample[]> = { left: [], right: [] };
  private last: { tS: number; wallS: number } | null = null;

  push(f: CapturedFrame, aspect: number, wallS: number): void {
    this.last = { tS: f.tS, wallS };
    for (const label of LABELS) {
      const b = this.buf[label];
      if (b.length > 0 && f.tS < b[b.length - 1]!.tS) b.length = 0; // clock restarted
      const h = f.hands.find((x) => x.label === label && isWhole(x.xy));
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
    this.last = null;
  }

  assess(label: HandLabel, luma: number | null, wallS: number): Quality {
    const nowS = this.last ? this.last.tS + (wallS - this.last.wallS) : Infinity;
    return assessQuality(this.buf[label], luma, nowS);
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
  /** Seconds since the newest video frame (Infinity before the first); null when no source is active. */
  frameAgeS: number | null;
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
    s.frameAgeS !== null && !(s.frameAgeS <= QUALITY.staleS)
      ? `fps: reported ${f1(s.reportedFps)} | no frames${Number.isFinite(s.frameAgeS) ? ` for ${s.frameAgeS.toFixed(1)} s` : " yet"}`
      : `fps: reported ${f1(s.reportedFps)} | camera ${f1(s.cameraFps)}${s.cameraFromCallbacks ? " (callbacks)" : ""} | inference ${f1(s.inferenceFps)}`,
    `luma: ${s.luma === null ? "-" : s.luma.toFixed(0)}`,
    handLine("left:", s.left),
    handLine("right:", s.right),
    `step: ${s.step}`,
  ].join("\n");
}
