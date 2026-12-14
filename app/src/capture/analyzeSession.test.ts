import { describe, expect, it } from "vitest";
import { analyzeSession } from "./analyzeSession";
import { parseSession, Recorder, serializeSession } from "./session";
import { testMeta } from "../test/meta";
import { handXy, openHand } from "../test/hand";

function record(aborted: boolean, extras = false) {
  const rec = new Recorder(testMeta());
  for (let i = 0; i < 30 * 60; i++) {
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

describe("analyzeSession, one hand asked for", () => {
  const asked = (guide: "left" | "right") => {
    const s = record(false);
    s.meta.guide = guide;
    return s;
  };

  it("measures that hand, whatever MediaPipe calls it now and then", () => {
    const s = asked("right");
    s.frames.forEach((f, i) => i % 10 === 5 && (f.hands[0]!.mpLabel = "Left"));
    const r = analyzeSession(s);
    expect(r.right).toEqual(analyzeSession(record(false)).right);
    expect(r.left).toBeNull();
  });

  it("is invalid when it mostly carries the other label", () => {
    const s = asked("right");
    s.frames.forEach((f, i) => i % 3 === 1 && (f.hands[0]!.mpLabel = "Left"));
    expect(analyzeSession(s).right).toEqual({ reason: "wrong_hand" });
  });

  it("is invalid when both hands carry its label", () => {
    const s = asked("right");
    for (const f of s.frames) f.hands.push({ mpLabel: "Right", score: 0.8, xy: f.hands[0]!.xy.map((v, i) => (i % 2 ? v : v - 0.3)) });
    expect(analyzeSession(s).right).toEqual({ reason: "wrong_hand" });
  });

  it("does not measure the same hand, seen twice, as the other one", () => {
    const s = asked("right");
    for (const f of s.frames) f.hands.push({ mpLabel: "Left", score: 0.8, xy: f.hands[0]!.xy.map((v) => v + 0.01) });
    expect(analyzeSession(s)).toMatchObject({ left: null, right: analyzeSession(record(false)).right! });
  });

  it("is invalid when only the other hand was seen", () => {
    expect(analyzeSession(asked("left")).left).toEqual({ reason: "wrong_hand" });
  });

  it("is not seen when there was no hand at all", () => {
    const s = asked("right");
    for (const f of s.frames) f.hands = [];
    expect(analyzeSession(s).right).toBeNull();
  });

  it("measures the other hand too when both are in the picture", () => {
    const s = asked("right");
    for (const f of s.frames) f.hands.push({ mpLabel: "Left", score: 0.9, xy: f.hands[0]!.xy.map((v, i) => (i % 2 ? v : v - 0.3)) });
    const r = analyzeSession(s);
    expect(r.right).toEqual(analyzeSession(record(false)).right);
    expect(r.left).not.toBeNull();
    expect("reason" in r.left!).toBe(false);
  });
});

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

  it("measures only seconds 2 to 29.5", () => {
    const s = record(false);
    const whole = analyzeSession(s);
    for (const f of s.frames) if (f.tS! < 2 || f.tS! > 29.5) f.hands[0]!.xy.fill(0.5);
    expect(analyzeSession(s)).toEqual(whole);
  });

  it("gives a longer recording the same result", () => {
    const s = record(false);
    const longer = { ...s, frames: [...s.frames, ...s.frames.map((f) => ({ ...f, tS: f.tS! + 30, hands: [] }))] };
    expect(analyzeSession(longer).right).toEqual(analyzeSession(s).right);
  });

  it("still counts a recording stopped after the window, not one stopped before", () => {
    const stopped = (atS: number) => {
      const s = record(true);
      return analyzeSession({ ...s, frames: s.frames.filter((f) => f.tS! <= atS) });
    };
    expect(stopped(29.6)).toEqual({ ...analyzeSession(record(false)), aborted: "hidden" });
    expect(stopped(29.4)).toEqual({ left: null, right: { reason: "incomplete" }, aborted: "hidden", framing: { left: null, right: null } });
  });

  it("counts frames missing at either end of the window", () => {
    const without = (from: number, to: number) => {
      const s = record(false);
      return analyzeSession({ ...s, frames: s.frames.filter((f) => f.tS! < from || f.tS! > to) }).right;
    };
    expect(without(1.5, 5)).toEqual({ reason: "invalid_missing" });
    expect(without(26, 29.6)).toEqual({ reason: "invalid_missing" });
    const ok = without(1.5, 3) as { missingFraction: number };
    expect(ok.missingFraction).toBeCloseTo(1 / 27.5, 2);
  });
});
