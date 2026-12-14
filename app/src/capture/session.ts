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
  guide?: HandLabel; // ghost-hand guide used: this hand asked for; skeleton hidden while recording (the live picture too, before 2026-12-14)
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

/** Every recording is measured over these seconds, so recordings of different lengths compare. */
export const COMPARISON_WINDOW = { startS: 2, endS: 29.5 } as const;

/** Long enough to be measured. */
export function coversWindow(s: Session): boolean {
  return s.frames.some((f) => f.tS !== null && f.tS >= COMPARISON_WINDOW.endS);
}

/** Which recording Export saves: one too short to measure never replaces one that can be. */
export function keepForExport(current: Session | null, next: Session): Session {
  return current && coversWindow(current) && !coversWindow(next) ? current : next;
}

const r5 = (v: number) => Math.round(v * 1e5) / 1e5;

export function sessionToJson(s: Session): unknown {
  return {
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
  };
}

export function serializeSession(s: Session): string {
  return JSON.stringify(sessionToJson(s));
}

const DAMAGED = "damaged Seismo landmarks file";

function check(ok: boolean): void {
  if (!ok) throw new Error(DAMAGED);
}

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isList = (v: unknown): v is any[] => Array.isArray(v);

/** `length` numbers; JSON stores NaN as null. */
function floats(v: unknown, length: number): Float32Array {
  check(isList(v) && v.length === length && v.every((x) => x === null || isNumber(x)));
  return Float32Array.from(v as (number | null)[], (x) => x ?? NaN);
}

function checkMeta(m: any): void {
  check(isNumber(m.imageWidth) && m.imageWidth > 0 && isNumber(m.imageHeight) && m.imageHeight > 0 && m.aborted !== undefined);
}

function parseFrame(f: any): RecordedFrame {
  check((f?.tS === null || isNumber(f?.tS)) && f.times !== undefined && isList(f.hands));
  return {
    tS: f.tS,
    times: f.times,
    hands: f.hands.map((h: any): MpHand => {
      check((h?.mpLabel === "Left" || h?.mpLabel === "Right") && isNumber(h.score));
      return {
        mpLabel: h.mpLabel,
        score: h.score,
        xy: floats(h.xy, 42),
        ...(h.z && { z: floats(h.z, 21) }),
        ...(h.world && { world: floats(h.world, 63) }),
      };
    }),
  };
}

/** Version 1 kept at most one hand per side, labelled from an unmirrored picture, and only frames with a time. */
function parseFrameV1(f: any): RecordedFrame {
  check(isNumber(f?.tS) && isList(f.hands));
  return {
    tS: f.tS,
    times: null,
    hands: f.hands.map((h: any): MpHand => {
      check((h?.label === "left" || h?.label === "right") && isNumber(h.score));
      return { mpLabel: h.label === "left" ? "Left" : "Right", score: h.score, xy: floats(h.xy, 42) };
    }),
  };
}

/** Opens a saved file; version 1 files come back in the version 2 shape. */
export function parseSession(text: string): Session {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("not a Seismo landmarks file");
  }
  return sessionFromJson(raw);
}

export function sessionFromJson(raw: any): Session {
  const meta = raw?.meta;
  if (!meta || meta.format !== "seismo-landmarks" || !Array.isArray(raw.frames)) {
    throw new Error("not a Seismo landmarks file");
  }
  switch (meta.formatVersion) {
    case 1:
      checkMeta(meta);
      return {
        meta: { ...meta, formatVersion: 2, clockFellBack: null, inputMirrored: false },
        frames: raw.frames.map(parseFrameV1),
      };
    case 2:
      checkMeta(meta);
      return { meta, frames: raw.frames.map(parseFrame) };
    default:
      throw new Error(`unsupported format version ${meta.formatVersion}`);
  }
}
