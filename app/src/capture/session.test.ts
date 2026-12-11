import { describe, expect, it } from "vitest";
import { keepForExport, MAX_RECORDING_S, Recorder, parseSession, serializeSession, type Session, type SessionMeta } from "./session";
import { testMeta } from "../test/meta";

describe("session file", () => {
  it("serialize then parse round-trips", () => {
    const rec = new Recorder(testMeta());
    const xy = Float32Array.from({ length: 42 }, (_, i) => i / 41 + 0.123456789);
    rec.push({ tS: 0, hands: [{ label: "right", score: 0.9, xy }] });
    rec.push({ tS: 0.016, hands: [] });
    const s = rec.finish();
    const back = parseSession(serializeSession(s));
    expect(back.meta).toEqual(s.meta);
    expect(back.frames).toHaveLength(2);
    expect(back.frames[1]!.hands).toEqual([]);
    const h = back.frames[0]!.hands[0]!;
    expect(h.label).toBe("right");
    for (let i = 0; i < 42; i++) expect(Math.abs(h.xy[i]! - xy[i]!)).toBeLessThan(1e-5);
  });

  it("parseSession rejects other files", () => {
    expect(() => parseSession("{}")).toThrow("not a Seismo landmarks file");
    const v2 = JSON.stringify({ meta: { ...testMeta(), formatVersion: 2 }, frames: [] });
    expect(() => parseSession(v2)).toThrow("unsupported format version 2");
  });

  it("push returns full past MAX_RECORDING_S and marks cap", () => {
    const rec = new Recorder(testMeta());
    expect(rec.push({ tS: MAX_RECORDING_S, hands: [] })).toBe("ok");
    expect(rec.push({ tS: MAX_RECORDING_S + 0.01, hands: [] })).toBe("full");
    expect(rec.push({ tS: 1, hands: [] })).toBe("full");
    const s = rec.finish();
    expect(s.meta.aborted).toBe("cap");
    expect(s.frames).toHaveLength(1);
  });

  it("abort sets meta.aborted, stops storing, and finish merges the patch", () => {
    const rec = new Recorder(testMeta());
    rec.abort("hidden");
    expect(rec.push({ tS: 0, hands: [] })).toBe("full");
    const s = rec.finish({ inferenceFps: 12 });
    expect(s.meta.aborted).toBe("hidden");
    expect(s.meta.inferenceFps).toBe(12);
    expect(s.frames).toHaveLength(0);
  });
});

describe("keepForExport", () => {
  const s = (aborted: SessionMeta["aborted"]): Session => ({ meta: { ...testMeta(), aborted }, frames: [] });
  it("does not let a stopped recording replace a complete one", () => {
    const good = s(null);
    expect(keepForExport(good, s("stopped_early"))).toBe(good);
  });
  it("otherwise keeps the newest", () => {
    const next = s(null), stopped = s("hidden");
    expect(keepForExport(s(null), next)).toBe(next);
    expect(keepForExport(s("stalled"), next)).toBe(next);
    expect(keepForExport(s("stalled"), stopped)).toBe(stopped);
    expect(keepForExport(null, stopped)).toBe(stopped);
  });
});
