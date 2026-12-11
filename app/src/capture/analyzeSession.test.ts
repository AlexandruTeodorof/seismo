import { describe, expect, it } from "vitest";
import { analyzeSession } from "./analyzeSession";
import { parseSession, Recorder, serializeSession } from "./session";
import { testMeta } from "../test/meta";
import { handXy, openHand } from "../test/hand";

function record(aborted: boolean, extras = false) {
  const rec = new Recorder(testMeta());
  for (let i = 0; i < 20 * 60; i++) {
    const t = i / 60;
    const p = openHand();
    for (const tip of [4, 8, 12, 16, 20]) p[tip] = [p[tip]![0], p[tip]![1] + 0.01 * Math.sin(2 * Math.PI * 5 * t)];
    rec.push({ tS: t, times: { now: t * 1000 }, hands: [{ mpLabel: "Right", score: 0.9, xy: handXy(p) }] });
    if (extras && i % 3 === 0) {
      // a frame the clock rejected: stored, but must change nothing
      rec.push({ tS: null, times: { now: t * 1000 }, hands: [] });
    }
  }
  if (aborted) rec.abort("hidden");
  return rec.finish();
}

describe("analyzeSession", () => {
  it("finds 5 Hz on a synthetic right hand", () => {
    const r = analyzeSession(record(false));
    expect(r.left).toBeNull();
    expect(r.right).not.toBeNull();
    expect("reason" in r.right!).toBe(false);
    const m = r.right as Exclude<typeof r.right, null | { reason: string }>;
    expect(Math.abs(m.fingers.middle.tip!.peakHz - 5)).toBeLessThan(0.1);
  });

  it("gives the same result with rejected frames stored, and after saving and opening the file", () => {
    const plain = analyzeSession(record(false));
    const s = record(false, true);
    expect(analyzeSession(s)).toEqual(plain);
    expect(analyzeSession(parseSession(serializeSession(s))).right).not.toBeNull();
  });

  it("drops a label given to two separate hands, though both are stored", () => {
    const s = record(false);
    for (const f of s.frames) f.hands.push({ ...f.hands[0]!, score: 0.8, xy: f.hands[0]!.xy.map((v) => v * 0.5) });
    expect(analyzeSession(s).right).toBeNull();
  });

  it("reads the labels the other way round when the picture was mirrored", () => {
    const s = record(false);
    s.meta.inputMirrored = true;
    expect(analyzeSession(s).right).toBeNull();
    expect(analyzeSession(s).left).not.toBeNull();
  });

  it("refuses an aborted session", () => {
    expect(analyzeSession(record(true))).toEqual({ left: null, right: null, aborted: "hidden" });
  });
});
