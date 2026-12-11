import { describe, expect, it } from "vitest";
import { keepForExport, MAX_RECORDING_S, Recorder, parseSession, serializeSession, type Session, type SessionMeta } from "./session";
import { testMeta } from "../test/meta";

describe("session file", () => {
  it("serialize then parse round-trips", () => {
    const rec = new Recorder(testMeta());
    const xy = Float32Array.from({ length: 42 }, (_, i) => i / 41 + 0.123456789);
    const z = Float32Array.from({ length: 21 }, (_, i) => -i / 50);
    const world = Float32Array.from({ length: 63 }, (_, i) => i / 1000);
    const times = { now: 1234.5, mediaTime: 7, captureTime: 1200.25, presentedFrames: 42 };
    rec.push({
      tS: 0,
      times,
      hands: [
        { mpLabel: "Right", score: 0.9, xy, z, world },
        { mpLabel: "Right", score: 0.6, xy }, // a second hand with the same label is kept too
      ],
    });
    rec.push({ tS: null, times: { now: 1240 }, hands: [] });
    const s = rec.finish();
    const back = parseSession(serializeSession(s));
    expect(back.meta).toEqual(s.meta);
    expect(back.frames).toHaveLength(2);
    expect(back.frames[1]).toEqual({ tS: null, times: { now: 1240 }, hands: [] });
    expect(back.frames[0]!.times).toEqual(times);
    expect(back.frames[0]!.hands.map((h) => h.score)).toEqual([0.9, 0.6]);
    const h = back.frames[0]!.hands[0]!;
    expect(h.mpLabel).toBe("Right");
    expect(h.z).toHaveLength(21);
    expect(h.world).toHaveLength(63);
    for (let i = 0; i < 21; i++) expect(h.z![i]).toBeCloseTo(z[i]!, 4);
    for (let i = 0; i < 63; i++) expect(h.world![i]).toBeCloseTo(world[i]!, 4);
    expect(back.frames[0]!.hands[1]!.z).toBeUndefined();
    for (let i = 0; i < 42; i++) expect(Math.abs(h.xy[i]! - xy[i]!)).toBeLessThan(1e-5);
  });

  it("parseSession rejects other files", () => {
    expect(() => parseSession("{}")).toThrow("not a Seismo landmarks file");
    const v3 = JSON.stringify({ meta: { ...testMeta(), formatVersion: 3 }, frames: [] });
    expect(() => parseSession(v3)).toThrow("unsupported format version 3");
  });

  it("opens version 1 files, which stored one labelled hand per side", () => {
    const { clockFellBack: _c, inputMirrored: _m, ...meta } = testMeta();
    const xy = Array.from({ length: 42 }, (_, i) => i / 42);
    const v1 = JSON.stringify({ meta: { ...meta, formatVersion: 1 }, frames: [{ tS: 0.5, hands: [{ label: "left", score: 0.8, xy }] }] });
    const s = parseSession(v1);
    expect(s.meta).toEqual({ ...testMeta(), clockFellBack: null });
    expect(s.frames).toEqual([{ tS: 0.5, times: null, hands: [{ mpLabel: "Left", score: 0.8, xy: Float32Array.from(xy) }] }]);
    expect(parseSession(serializeSession(s))).toEqual({ ...s, frames: [{ ...s.frames[0]!, hands: [{ ...s.frames[0]!.hands[0]!, xy: expect.any(Float32Array) }] }] });
  });

  it("push returns full past MAX_RECORDING_S and marks cap", () => {
    const rec = new Recorder(testMeta());
    expect(rec.push({ tS: MAX_RECORDING_S, times: null, hands: [] })).toBe("ok");
    expect(rec.push({ tS: MAX_RECORDING_S + 0.01, times: null, hands: [] })).toBe("full");
    expect(rec.push({ tS: 1, times: null, hands: [] })).toBe("full");
    const s = rec.finish();
    expect(s.meta.aborted).toBe("cap");
    expect(s.frames).toHaveLength(1);
  });

  it("abort sets meta.aborted, stops storing, and finish merges the patch", () => {
    const rec = new Recorder(testMeta());
    rec.abort("hidden");
    expect(rec.push({ tS: 0, times: null, hands: [] })).toBe("full");
    const s = rec.finish({ inferenceFps: 12 });
    expect(s.meta.aborted).toBe("hidden");
    expect(s.meta.inferenceFps).toBe(12);
    expect(s.frames).toHaveLength(0);
  });
});

describe("keepForExport", () => {
  const s = (lastS: number, aborted: SessionMeta["aborted"] = null): Session => ({
    meta: { ...testMeta(), aborted },
    frames: [{ tS: lastS, times: null, hands: [] }],
  });
  it("does not let a recording too short to measure replace one that can be", () => {
    const good = s(30);
    expect(keepForExport(good, s(29.4, "stopped_early"))).toBe(good);
    const stoppedLate = s(40, "stopped_early");
    expect(keepForExport(stoppedLate, s(5, "hidden"))).toBe(stoppedLate);
  });
  it("otherwise keeps the newest, even if it was stopped", () => {
    const next = s(30), late = s(40, "stopped_early"), short = s(5, "hidden");
    expect(keepForExport(s(30), next)).toBe(next);
    expect(keepForExport(s(60), late)).toBe(late);
    expect(keepForExport(s(3, "stalled"), short)).toBe(short);
    expect(keepForExport(null, short)).toBe(short);
  });
});

describe("parseSession, damaged files", () => {
  const good = () => {
    const rec = new Recorder(testMeta());
    const xy = new Float32Array(42).fill(0.5);
    rec.push({ tS: 0, times: null, hands: [{ mpLabel: "Left", score: 0.9, xy, z: new Float32Array(21), world: new Float32Array(63) }] });
    return JSON.parse(serializeSession(rec.finish()));
  };
  const cases: [string, (f: any) => void][] = [
    ["too few points", (f) => f.frames[0].hands[0].xy.pop()],
    ["too few depths", (f) => f.frames[0].hands[0].z.pop()],
    ["a point that is not a number", (f) => (f.frames[0].hands[0].xy[3] = "x")],
    ["an unknown label", (f) => (f.frames[0].hands[0].mpLabel = "Middle")],
    ["a missing time", (f) => delete f.frames[0].tS],
    ["missing hands", (f) => delete f.frames[0].hands],
    ["a picture without size", (f) => (f.meta.imageHeight = 0)],
    ["no word on whether it was aborted", (f) => delete f.meta.aborted],
  ];
  it("opens the intact one", () => expect(() => parseSession(JSON.stringify(good()))).not.toThrow());
  for (const [name, damage] of cases) {
    it(`refuses ${name}`, () => {
      const f = good();
      damage(f);
      expect(() => parseSession(JSON.stringify(f))).toThrow("damaged Seismo landmarks file");
    });
  }
  it("reads a point that was never a number back as one, not as zero", () => {
    const f = good();
    f.frames[0].hands[0].xy[3] = null; // how JSON stores NaN
    expect(parseSession(JSON.stringify(f)).frames[0]!.hands[0]!.xy[3]).toBeNaN();
  });
});
