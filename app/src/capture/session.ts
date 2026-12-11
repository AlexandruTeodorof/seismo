import type { CapturedFrame, ClockSource, HandLabel } from "./types";

export const MAX_RECORDING_S = 600; // matches analyzeHand's span limit

export interface SessionMeta {
  format: "seismo-landmarks";
  formatVersion: 1;
  algorithmVersion: string;
  createdAt: string; // ISO
  source: "camera" | "file";
  facingMode: string | null;
  imageWidth: number;
  imageHeight: number;
  reportedFps: number | null;
  measuredCameraFps: number | null;
  inferenceFps: number | null;
  delegate: "GPU" | "CPU";
  clock: ClockSource;
  viewMode: "mirror" | "outline";
  guide?: HandLabel; // ghost-hand guide used: this hand asked for, live picture and skeleton hidden while recording
  userAgent: string;
  aborted: null | "hidden" | "resized" | "cap" | "stopped_early" | "stalled";
  plannedDurationS: number | null;
}

export interface Session {
  meta: SessionMeta;
  frames: CapturedFrame[];
}

export class Recorder {
  private meta: SessionMeta;
  private frames: CapturedFrame[] = [];
  private full = false;

  constructor(meta: SessionMeta) {
    this.meta = { ...meta };
  }

  push(f: CapturedFrame): "ok" | "full" {
    if (this.full) return "full";
    if (f.tS > MAX_RECORDING_S) {
      this.full = true;
      this.meta.aborted = "cap";
      return "full";
    }
    this.frames.push(f);
    return "ok";
  }

  abort(reason: NonNullable<SessionMeta["aborted"]>): void {
    this.meta.aborted = reason;
    this.full = true;
  }

  finish(patch: Partial<SessionMeta> = {}): Session {
    return { meta: { ...this.meta, ...patch }, frames: this.frames };
  }
}

/** Which recording Export saves: a stopped one never replaces a complete one. */
export function keepForExport(current: Session | null, next: Session): Session {
  return current && current.meta.aborted === null && next.meta.aborted !== null ? current : next;
}

const r5 = (v: number) => Math.round(v * 1e5) / 1e5;

export function serializeSession(s: Session): string {
  return JSON.stringify({
    meta: s.meta,
    frames: s.frames.map((f) => ({
      tS: f.tS,
      hands: f.hands.map((h) => ({ label: h.label, score: h.score, xy: Array.from(h.xy, r5) })),
    })),
  });
}

export function parseSession(text: string): Session {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("not a Seismo landmarks file");
  }
  const meta = raw?.meta;
  if (!meta || meta.format !== "seismo-landmarks" || !Array.isArray(raw.frames)) {
    throw new Error("not a Seismo landmarks file");
  }
  if (meta.formatVersion !== 1) throw new Error(`unsupported format version ${meta.formatVersion}`);
  const frames: CapturedFrame[] = raw.frames.map((f: any) => ({
    tS: f.tS,
    hands: (f.hands as any[]).map((h) => ({
      label: h.label as HandLabel,
      score: h.score,
      xy: Float32Array.from(h.xy as number[]),
    })),
  }));
  return { meta: meta as SessionMeta, frames };
}

