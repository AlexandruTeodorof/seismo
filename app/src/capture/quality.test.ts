import { describe, expect, it } from "vitest";
import { FrameCountMeter, QUALITY, RateMeter, assessQuality, meanLuma, type QualitySample } from "./quality";

function stream(fps: number, seconds: number, opts: { handFrac?: number; every?: number } = {}): QualitySample[] {
  const n = Math.round(fps * seconds) + 1;
  const out: QualitySample[] = [];
  for (let i = 0; i < n; i++) {
    const detected = opts.every ? i % opts.every !== 0 : true;
    out.push({ tS: i / fps, detected, handFrac: detected ? (opts.handFrac ?? 0.2) : null });
  }
  return out;
}

describe("assessQuality", () => {
  it("is good at 60 fps with a large hand and good light", () => {
    const q = assessQuality(stream(60, 2), 120);
    expect(q.level).toBe("good");
    expect(q.issues).toEqual([]);
    expect(q.effectiveFps).toBeCloseTo(60, 0);
    expect(q.handFrac).toBeCloseTo(0.2, 5);
  });

  it("warns at 24 fps (low_fps)", () => {
    const q = assessQuality(stream(24, 2), 120);
    expect(q.level).toBe("warn");
    expect(q.issues).toEqual(["low_fps"]);
  });

  it("is bad at 15 fps (very_low_fps)", () => {
    const q = assessQuality(stream(15, 2), 120);
    expect(q.level).toBe("bad");
    expect(q.issues).toContain("very_low_fps");
    expect(q.issues).not.toContain("low_fps");
  });

  it("is bad when 20% of frames are undetected (missing)", () => {
    const q = assessQuality(stream(60, 2, { every: 5 }), 120);
    expect(q.level).toBe("bad");
    expect(q.issues).toContain("missing");
  });

  it("flags a small hand and a dark image", () => {
    expect(assessQuality(stream(60, 2, { handFrac: 0.05 }), 120).issues).toEqual(["hand_small"]);
    const dark = assessQuality(stream(60, 2), 40);
    expect(dark.issues).toEqual(["dark"]);
    expect(dark.level).toBe("warn");
  });

  it("ignores null luma and null handFrac", () => {
    const s = stream(60, 2).map((x) => ({ ...x, handFrac: null }));
    const q = assessQuality(s, null);
    expect(q.issues).toEqual([]);
    expect(q.handFrac).toBeNull();
    expect(q.luma).toBeNull();
  });

  it("is bad with no_hand and no NaN when nothing is detected", () => {
    const s = stream(60, 2).map((x) => ({ ...x, detected: false, handFrac: null }));
    const q = assessQuality(s, 120);
    expect(q.level).toBe("bad");
    expect(q.issues).toEqual(["no_hand"]);
    expect(q.effectiveFps).toBe(0);
    expect(q.detectedFraction).toBe(0);
    expect(Number.isNaN(q.effectiveFps)).toBe(false);
  });

  it("handles empty input and a single detected sample", () => {
    const e = assessQuality([], null);
    expect(e.issues).toEqual(["no_hand"]);
    expect(e.effectiveFps).toBe(0);
    const one = assessQuality([{ tS: 0, detected: true, handFrac: 0.2 }], 120);
    expect(one.effectiveFps).toBe(0);
    expect(one.issues).not.toContain("low_fps");
    expect(one.issues).not.toContain("very_low_fps");
  });

  it("uses only the last windowS seconds", () => {
    const old = stream(60, 3).map((x) => ({ ...x, detected: false, handFrac: null }));
    const recent = stream(60, 2).map((x) => ({ ...x, tS: x.tS + 3.01 }));
    const q = assessQuality([...old, ...recent], 120);
    expect(q.level).toBe("good");
    expect(QUALITY.windowS).toBe(2);
  });
});

describe("meanLuma", () => {
  it("is 255 for white and about 76.2 for red", () => {
    expect(meanLuma(new Uint8ClampedArray(16).fill(255))).toBeCloseTo(255, 5);
    const red = new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255]);
    expect(meanLuma(red)).toBeCloseTo(76.245, 2);
  });
});

describe("RateMeter", () => {
  it("measures about 30 ticks/s", () => {
    const m = new RateMeter();
    expect(m.rate()).toBe(0);
    for (let i = 0; i <= 90; i++) m.tick(i / 30);
    expect(m.rate()).toBeGreaterThan(29.5);
    expect(m.rate()).toBeLessThan(30.5);
  });
  it("is 0 with fewer than 2 ticks", () => {
    const m = new RateMeter();
    m.tick(1);
    expect(m.rate()).toBe(0);
  });
});

describe("FrameCountMeter", () => {
  it("measures presented frames per second even when callbacks are sparse", () => {
    const m = new FrameCountMeter();
    // callbacks every 250 ms while the camera presents 30 frames/s
    for (let i = 0; i <= 16; i++) m.tick(i * 0.25, 100 + i * 7.5);
    expect(m.rate()).toBeCloseTo(30, 5);
  });
  it("uses only the last 2 s", () => {
    const m = new FrameCountMeter();
    for (let i = 0; i <= 10; i++) m.tick(i * 0.25, i * 15); // 60 fps for 2.5 s
    for (let i = 11; i <= 30; i++) m.tick(i * 0.25, 150 + (i - 10) * 5); // then 20 fps
    expect(m.rate()).toBeCloseTo(20, 5);
  });
  it("is 0 with fewer than 2 ticks or no elapsed time", () => {
    const m = new FrameCountMeter();
    expect(m.rate()).toBe(0);
    m.tick(1, 10);
    expect(m.rate()).toBe(0);
    m.tick(1, 12);
    expect(m.rate()).toBe(0);
  });
  it("restarts when the frame counter goes backwards (new source)", () => {
    const m = new FrameCountMeter();
    m.tick(0, 500);
    m.tick(1, 530);
    m.tick(1.5, 3);
    m.tick(2.5, 33);
    expect(m.rate()).toBeCloseTo(30, 5);
  });
});
