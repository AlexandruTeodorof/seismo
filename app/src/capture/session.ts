import type { ClockSource, HandLabel, MpHand, RecordedFrame } from "./types";

export const MAX_RECORDING_S = 600; // matches analyzeHand's span limit

export interface SessionMeta {
  format: "seismo-landmarks";
  formatVersion: 2;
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
  clockFellBack: boolean | null; // the clock had to change source; null: from a version 1 file
  inputMirrored: boolean; // whether the frames given to MediaPipe were mirrored, which swaps its labels
  viewMode: "mirror" | "outline";
  guide?: HandLabel; // ghost-hand guide used: this hand asked for, live picture and skeleton hidden while recording
  userAgent: string;
  aborted: null | "hidden" | "resized" | "cap" | "stopped_early" | "stalled";
  plannedDurationS: number | null;
}

export interface Session {
  meta: SessionMeta;
  frames: RecordedFrame[];
}

export class Recorder {
  private meta: SessionMeta;
  private frames: RecordedFrame[] = [];
  private full = false;

  constructor(meta: SessionMeta) {
    this.meta = { ...meta };
  }

  push(f: RecordedFrame): "ok" | "full" {
    if (this.full) return "full";
    if (f.tS !== null && f.tS > MAX_RECORDING_S) {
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
      times: f.times,
      hands: f.hands.map((h) => ({
        mpLabel: h.mpLabel,
        score: h.score,
        xy: Array.from(h.xy, r5),
        z: h.z && Array.from(h.z, r5),
        world: h.world && Array.from(h.world, r5),
      })),
    })),
  });
}

const floats = (v: number[]) => Float32Array.from(v);

function parseFrame(f: any): RecordedFrame {
  return {
    tS: f.tS,
    times: f.times,
    hands: (f.hands as any[]).map((h) => ({
      mpLabel: h.mpLabel,
      score: h.score,
      xy: floats(h.xy),
      ...(h.z && { z: floats(h.z) }),
      ...(h.world && { world: floats(h.world) }),
    })),
  };
}

/** Version 1 kept at most one hand per side, labelled from an unmirrored picture, and only frames with a time. */
function parseFrameV1(f: any): RecordedFrame {
  return {
    tS: f.tS,
    times: null,
    hands: (f.hands as any[]).map((h): MpHand => ({ mpLabel: h.label === "left" ? "Left" : "Right", score: h.score, xy: floats(h.xy) })),
  };
}

/** Opens a saved file; version 1 files come back in the version 2 shape. */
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
  switch (meta.formatVersion) {
    case 1:
      return {
        meta: { ...meta, formatVersion: 2, clockFellBack: null, inputMirrored: false },
        frames: raw.frames.map(parseFrameV1),
      };
    case 2:
      return { meta, frames: raw.frames.map(parseFrame) };
    default:
      throw new Error(`unsupported format version ${meta.formatVersion}`);
  }
}
