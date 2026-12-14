import { describe, it, expect } from "vitest";
import { analyzeHand, type HandMetrics } from "./analyze";
import type { LandmarkFrame } from "./landmarks";
import { tremorSize } from "./spectral";
import { rng } from "./synth";
import { ALGORITHM_VERSION } from "./types";
import { handXy, openHand, type P } from "../test/hand";

// Hand size of the shared open hand (src/test/hand.ts).
const HAND = 0.2;

/** Frames at `fps` for `durationS`, each built by `animate(t, hand)` from a fresh open hand. */
function record(durationS: number, fps: number, animate: (t: number, p: P[]) => void = () => {}): LandmarkFrame[] {
  const frames: LandmarkFrame[] = [];
  for (let i = 0; i < Math.round(durationS * fps); i++) {
    const t = i / fps;
    const p = openHand();
    animate(t, p);
    frames.push({ tS: t, xy: handXy(p) });
  }
  return frames;
}

const shift = (p: P[], i: number, dx: number, dy: number) => {
  p[i] = [p[i]![0] + dx, p[i]![1] + dy];
};

/** Middle tip at 5 Hz, 0.05 hand lengths, along a 30° axis. */
const middleTremor = (t: number, p: P[]) => {
  const a = 0.05 * HAND * Math.sin(2 * Math.PI * 5 * t);
  shift(p, 12, a * Math.cos(Math.PI / 6), a * Math.sin(Math.PI / 6));
};

function ok(r: ReturnType<typeof analyzeHand>): HandMetrics {
  if ("reason" in r) throw new Error(`unexpected ${r.reason}`);
  return r;
}

/** Index PIP placed at `deg` from the wrist→MCP direction. */
function setIndexFlexion(p: P[], deg: number) {
  const mcp = p[5]!;
  const d: P = [mcp[0] - p[0]![0], mcp[1] - p[0]![1]];
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  p[6] = [mcp[0] + 0.4 * (c * d[0] - s * d[1]), mcp[1] + 0.4 * (s * d[0] + c * d[1])];
}

function nanPaths(v: unknown, path = "$", out: string[] = []): string[] {
  if (typeof v === "number") {
    if (Number.isNaN(v)) out.push(path);
  } else if (ArrayBuffer.isView(v)) {
    Array.from(v as unknown as ArrayLike<number>).forEach((x, i) => Number.isNaN(x) && out.push(`${path}[${i}]`));
  } else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) nanPaths(x, `${path}.${k}`, out);
  }
  return out;
}

describe("analyzeHand", () => {
  it("gives back a tremor's true size once the resampling loss is corrected (T9 fix a)", () => {
    for (const [fps, hz] of [[24, 6], [30, 8], [25, 4]] as const) {
      const r = ok(analyzeHand(record(30, fps, (t, p) => shift(p, 12, 0, 0.05 * HAND * Math.sin(2 * Math.PI * hz * t + 0.7)))));
      const m = r.fingers.middle.tip!;
      const size = tremorSize({ ...m, jitterRms: 0 }, r.sourceFps).rms; // no tracking noise in a synthetic hand
      expect(Math.abs(size / (0.05 / Math.SQRT2) - 1)).toBeLessThan(0.02);
    }
  });

  it("measures slow movement (0.5-2 Hz) apart from tremor", () => {
    const at = (hz: number) =>
      ok(analyzeHand(record(30, 30, (t, p) => shift(p, 12, 0, 0.05 * HAND * Math.sin(2 * Math.PI * hz * t))))).fingers.middle.tip!;
    const rms = 0.05 / Math.SQRT2;
    expect(Math.abs(at(1).slowRms - rms) / rms).toBeLessThan(0.05);
    expect(at(1).rmsAmplitude).toBeLessThan(rms * 0.1);
    expect(at(5).slowRms).toBeLessThan(rms * 0.05);
    expect(at(0.1).slowRms).toBeLessThan(rms * 0.1);
  });

  it("middle fingertip 5 Hz tremor: peak, amplitude, and isolation from other fingers", () => {
    const r = ok(analyzeHand(record(30, 60, middleTremor)));
    const mid = r.fingers.middle.tip!;
    expect(Math.abs(mid.peakHz - 5)).toBeLessThan(0.1);
    expect(Math.abs(mid.rmsAmplitude / (0.05 / Math.SQRT2) - 1)).toBeLessThan(0.1);
    expect(r.fingers.index.tip!.bandPower).toBeLessThan(0.01 * mid.bandPower);
    expect(mid.band).toEqual([2, 20]);
    expect(mid.tsi).not.toBeNull();
    expect(mid.variability!.sdHz).toBeLessThan(0.1);
    expect(r.sourceFps).toBeCloseTo(60, 6);
    expect(r.missingFraction).toBe(0);
    expect(r.valid).toBe(true);
  });

  it("static index flexed at a right angle → meanDeg 90", () => {
    const r = ok(analyzeHand(record(10, 30, (_, p) => setIndexFlexion(p, 90))));
    expect(Math.abs(r.fingers.index.flexion.meanDeg - 90)).toBeLessThan(1);
    expect(Math.abs(r.fingers.index.flexion.driftDegPerMin)).toBeLessThan(0.01);
  });

  it("flexion rising 6° over 60 s → driftDegPerMin 6", () => {
    const r = ok(analyzeHand(record(60, 30, (t, p) => setIndexFlexion(p, 30 + (6 * t) / 60))));
    expect(Math.abs(r.fingers.index.flexion.driftDegPerMin - 6)).toBeLessThan(0.5);
    expect(Math.abs(r.fingers.index.flexion.meanDeg - 33)).toBeLessThan(1);
  });

  it("whole hand translating at 6 Hz shows in the wrist, not the tips", () => {
    const r = ok(
      analyzeHand(
        record(30, 60, (t, p) => {
          const d = 0.05 * HAND * Math.sin(2 * Math.PI * 6 * t);
          for (let i = 0; i < 21; i++) shift(p, i, d, 0.5 * d);
        }),
      ),
    );
    const w = r.wrist!;
    expect(Math.abs(w.peakHz - 6)).toBeLessThan(0.1);
    for (const f of ["thumb", "index", "middle", "ring", "little"] as const) {
      expect(r.fingers[f].tip!.bandPower).toBeLessThan(0.05 * w.bandPower);
    }
  });

  it("middle and ring oscillating together are coherent", () => {
    const noise = rng(7);
    const r = ok(
      analyzeHand(
        record(30, 60, (t, p) => {
          const a = 0.05 * HAND * Math.sin(2 * Math.PI * 5 * t);
          shift(p, 12, a + 0.002 * (noise() - 0.5), 0.002 * (noise() - 0.5));
          shift(p, 16, a + 0.002 * (noise() - 0.5), 0.002 * (noise() - 0.5));
        }),
      ),
    );
    expect(r.coherence).toHaveLength(6);
    const mr = r.coherence.find((c) => c.pair.includes("middle") && c.pair.includes("ring"))!;
    expect(mr.value!).toBeGreaterThan(0.9);
  });

  it("review focus 1: 24 fps source → peak 5 Hz, band [2, 10.8]", () => {
    const r = ok(analyzeHand(record(30, 24, middleTremor)));
    const mid = r.fingers.middle.tip!;
    expect(Math.abs(mid.peakHz - 5)).toBeLessThan(0.1);
    expect(mid.band[0]).toBe(2);
    expect(mid.band[1]).toBeCloseTo(10.8, 9);
  });

  it("review focus 4: 3 s recording → too_short", () => {
    expect(analyzeHand(record(3, 60, middleTremor))).toEqual({ reason: "too_short" });
  });

  it("15% of frames undetected → invalid_missing; all undetected → no_hand", () => {
    const frames = record(30, 60, middleTremor);
    const holed = frames.map((f, i) => (i % 20 < 3 ? { tS: f.tS, xy: null } : f));
    expect(analyzeHand(holed)).toEqual({ reason: "invalid_missing" });
    expect(analyzeHand(frames.map((f) => ({ tS: f.tS, xy: null })))).toEqual({ reason: "no_hand" });
    expect(analyzeHand([])).toEqual({ reason: "no_hand" });
  });

  it("5% undetected frames still analyses, reporting the frame missing fraction", () => {
    const frames = record(30, 60, middleTremor).map((f, i) => (i % 20 === 0 ? { tS: f.tS, xy: null } : f));
    const r = ok(analyzeHand(frames));
    expect(r.missingFraction).toBeCloseTo(0.05, 9);
    // effective rate of detected frames: 1710 frames (1..1799, frame 0 is null) over 1798/60 s
    expect(r.sourceFps).toBeCloseTo(1709 / (1798 / 60), 6);
    expect(Math.abs(r.fingers.middle.tip!.peakHz - 5)).toBeLessThan(0.1);
  });

  it("a 4 s hole with no null frames counts against the expected frames → invalid_missing", () => {
    const frames = record(30, 60, middleTremor).filter((f) => f.tS < 10 || f.tS >= 14);
    expect(analyzeHand(frames)).toEqual({ reason: "invalid_missing" });
  });

  it("steady skipping of every 3rd frame analyses for both even and odd kept-frame counts", () => {
    const all = record(30, 60, middleTremor);
    // Dropping index i % 3 === 2 from 1800 frames keeps 1200 (even); also dropping the last frame keeps 1199 (odd).
    const skipped = all.filter((_, i) => i % 3 !== 2);
    for (const frames of [skipped, skipped.slice(0, -1)]) {
      const r = ok(analyzeHand(frames));
      expect(r.sourceFps).toBeGreaterThan(39);
      expect(r.sourceFps).toBeLessThan(41);
      expect(r.missingFraction).toBeLessThan(0.01);
      const band = r.fingers.middle.tip!.band;
      expect(band[0]).toBe(2);
      expect(band[1]).toBeCloseTo(18, 0);
    }
    expect(skipped.length % 2).toBe(0);
    expect(skipped.slice(0, -1).length % 2).toBe(1);
  });

  it("timestamps in milliseconds → bad_timestamps", () => {
    const frames = record(30, 60, middleTremor).map((f) => ({ tS: f.tS * 1000, xy: f.xy }));
    expect(analyzeHand(frames)).toEqual({ reason: "bad_timestamps" });
  });

  it("12 fps source → low_fps", () => {
    expect(analyzeHand(record(30, 12, middleTremor))).toEqual({ reason: "low_fps" });
  });

  it("carries ALGORITHM_VERSION and contains no NaN anywhere", () => {
    for (const frames of [record(30, 60, middleTremor), record(10, 30), record(30, 24, middleTremor)]) {
      const r = ok(analyzeHand(frames));
      expect(r.algorithmVersion).toBe(ALGORITHM_VERSION);
      expect(nanPaths(r)).toEqual([]);
    }
  });
});
