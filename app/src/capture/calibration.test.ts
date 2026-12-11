import { describe, expect, it } from "vitest";
import { analyzeSession } from "./analyzeSession";
import { calibrate, correctSize, loadCalibration, sizeRatio, type Calibration } from "./calibration";
import { Recorder, type Session } from "./session";
import { testMeta } from "../test/meta";
import { handXy, openHand } from "../test/hand";
import { rng } from "../dsp/synth";

/** Every landmark jitters by `noise`; the little finger also shakes at 5 Hz and the whole hand sways. */
function photo(o: { noise?: number; shake?: number; sway?: number; hands?: ("left" | "right")[]; flicker?: boolean; aspect?: number; aborted?: boolean } = {}): Session {
  const rand = rng(1);
  const rec = new Recorder({ ...testMeta(), imageWidth: 720 * (o.aspect ?? 1), imageHeight: 720 });
  for (let i = 0; i < 20 * 30; i++) {
    const t = i / 30;
    const p = openHand();
    const dx = (o.sway ?? 0) * Math.sin(2 * Math.PI * 0.3 * t);
    for (let k = 0; k < 21; k++) {
      const n = () => (rand() - 0.5) * (o.noise ?? 0.001);
      p[k] = [p[k]![0] + dx + n(), p[k]![1] + n()];
    }
    p[20] = [p[20]![0], p[20]![1] + (o.shake ?? 0) * Math.sin(2 * Math.PI * 5 * t)];
    const q = p.map(([x, y]) => [x / (o.aspect ?? 1), y] as [number, number]);
    const hands = o.flicker && i === 100 ? (["left"] as const) : (o.hands ?? ["right"]);
    rec.push({ tS: t, hands: hands.map((label) => ({ label, score: 0.9, xy: handXy(q) })) });
  }
  if (o.aborted) rec.abort("hidden");
  return rec.finish();
}
const run = (s: Session) => calibrate(s, analyzeSession(s));
const good = (): Calibration => {
  const c = run(photo());
  if (typeof c === "string") throw new Error(c);
  return c;
};

describe("calibrate", () => {
  it("measures the jitter of every signal in a photo", () => {
    const c = good();
    for (const s of ["wrist", "thumb", "index", "middle", "ring", "little"] as const) {
      expect(c.jitter[s].tremor).toBeGreaterThan(0);
      expect(c.jitter[s].tremor).toBeLessThan(0.005);
      expect(c.jitter[s].slow).toBeGreaterThan(0);
    }
    expect(c.handSize).toBeCloseTo(0.2, 2);
  });

  it("works whichever hand the photo is taken for", () => {
    expect(typeof run(photo({ hands: ["left"] }))).toBe("object");
  });

  it("accepts a photo whose hand label flickers for one frame", () => {
    expect(typeof run(photo({ flicker: true }))).toBe("object");
  });

  it("gives the same result on a sideways phone", () => {
    const c = run(photo({ aspect: 16 / 9 }));
    expect((c as Calibration).handSize).toBeCloseTo(0.2, 2);
    expect(typeof run(photo({ sway: 0.002 }))).toBe("object"); // wanders 0.7% of hand size
    expect(typeof run(photo({ sway: 0.002, aspect: 16 / 9 }))).toBe("object");
    expect(run(photo({ sway: 0.0035 }))).toBe("moved"); // 1.2%
    expect(run(photo({ sway: 0.0035, aspect: 16 / 9 }))).toBe("moved");
  });

  it("rejects anything that is not a still photo of one hand", () => {
    expect(run(photo({ sway: 0.006 }))).toBe("moved"); // a real hand drifts
    expect(run(photo({ shake: 0.004 }))).toBe("moved"); // a real hand trembles
    expect(run(photo({ hands: ["left", "right"] }))).toBe("two_hands");
    expect(run(photo({ hands: [] }))).toBe("bad_recording");
    expect(run(photo({ aborted: true }))).toBe("bad_recording");
  });
});

describe("correctSize", () => {
  it("removes jitter as power, not as a plain difference", () => {
    expect(correctSize(0.005, 0.003)).toEqual({ size: expect.closeTo(0.004, 9), uncertain: false });
  });
  it("marks a result uncertain when jitter explains half of it or more", () => {
    expect(correctSize(0.0041, 0.003).uncertain).toBe(true);
    expect(correctSize(0.0043, 0.003).uncertain).toBe(false);
  });
  it("never goes below zero", () => {
    expect(correctSize(0.002, 0.003)).toEqual({ size: 0, uncertain: true });
  });
  it("recovers a real tremor that jitter had inflated", () => {
    const get = (s: Session) => {
      const r = analyzeSession(s).right;
      if (!r || "reason" in r) throw new Error("no result");
      return r.fingers.little.tip!.rmsAmplitude;
    };
    const noise = 0.006;
    const still = get(photo({ noise }));
    const clean = get(photo({ noise: 0, shake: 0.002 }));
    const noisy = get(photo({ noise, shake: 0.002 }));
    // Jitter larger than the tremor: raw reads 50-70% too big; corrected scatters about 15% around the truth.
    expect(noisy).toBeGreaterThan(clean * 1.4);
    expect(Math.abs(correctSize(noisy, still).size - clean) / clean).toBeLessThan(0.2);
  });
});

describe("sizeRatio", () => {
  it("compares the hand size in a recording with the photo", () => {
    expect(sizeRatio(photo(), "right", good())).toBeCloseTo(1, 2);
    expect(sizeRatio(photo(), "right", { ...good(), handSize: 0.1 })).toBeCloseTo(2, 1);
    expect(sizeRatio(photo(), "left", good())).toBeNull();
  });
});

describe("loadCalibration", () => {
  it("reads back what was saved", () => {
    const c = good();
    expect(loadCalibration(JSON.stringify(c))).toEqual(c);
  });
  it("ignores nothing, damaged data and another algorithm version", () => {
    expect(loadCalibration(null)).toBeNull();
    expect(loadCalibration("{oops")).toBeNull();
    expect(loadCalibration("null")).toBeNull();
    expect(loadCalibration(JSON.stringify({ ...good(), jitter: {} }))).toBeNull();
    expect(loadCalibration(JSON.stringify({ ...good(), algorithmVersion: "0" }))).toBeNull();
  });
});
