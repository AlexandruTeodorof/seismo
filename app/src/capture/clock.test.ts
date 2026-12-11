import { describe, expect, it } from "vitest";
import { FrameClock } from "./clock";

const meta = (now: number, mediaTime?: number) => ({ now, mediaTime, width: 1280, height: 720 });

describe("FrameClock", () => {
  it("starts at zero and follows mediaTime", () => {
    const c = new FrameClock();
    expect(c.next(meta(0, 10.0))).toBe(0);
    expect(c.next(meta(33, 10.0333))).toBeCloseTo(0.0333, 6);
    expect(c.next(meta(67, 10.0667))).toBeCloseTo(0.0667, 6);
    expect(c.source).toBe("mediaTime");
    expect(c.fellBack).toBe(false);
  });

  it("drops a duplicate mediaTime", () => {
    const c = new FrameClock();
    c.next(meta(0, 1.0));
    expect(c.next(meta(10, 1.0))).toBeNull();
  });

  it("falls back to now without a jump when mediaTime goes backwards", () => {
    const c = new FrameClock();
    expect(c.next(meta(1000, 5.0))).toBeCloseTo(0, 9);
    expect(c.next(meta(1100, 5.1))).toBeCloseTo(0.1, 9);
    expect(c.next(meta(1150, 4.0))).toBeCloseTo(0.15, 9);
    expect(c.fellBack).toBe(true);
    expect(c.source).toBe("now");
  });

  it("uses now when mediaTime is absent", () => {
    const c = new FrameClock();
    expect(c.next(meta(2000))).toBe(0);
    expect(c.next(meta(2016.7))).toBeCloseTo(0.0167, 6);
    expect(c.source).toBe("now");
    expect(c.fellBack).toBe(false);
  });

  it("returns null for a now that does not advance, on the now source", () => {
    const c = new FrameClock();
    c.next(meta(2000));
    expect(c.next(meta(2000))).toBeNull();
    expect(c.next(meta(1990))).toBeNull();
    expect(c.next(meta(2020))).toBeCloseTo(0.02, 9);
  });

  it("returns null for a non-advancing now right after the switch", () => {
    const c = new FrameClock();
    c.next(meta(1000, 5.0));
    expect(c.next(meta(1000, 4.0))).toBeNull();
    expect(c.source).toBe("now");
    expect(c.next(meta(1040, 4.1))).toBeCloseTo(0.04, 9);
  });

  it("switches on a non-finite mediaTime", () => {
    const c = new FrameClock();
    c.next(meta(0, 1.0));
    expect(c.next(meta(30, NaN))).toBeCloseTo(0.03, 9);
    expect(c.fellBack).toBe(true);
  });

  const pm = (now: number, presentedFrames: number, mediaTime?: number, captureTime?: number) => ({
    now, mediaTime, presentedFrames, captureTime, width: 720, height: 1280,
  });

  it("falls back to captureTime when mediaTime is stuck but frames are presented (iOS live camera)", () => {
    const c = new FrameClock();
    expect(c.next(pm(5000, 1, 7.0, 1000))).toBe(0);
    expect(c.next(pm(5040, 2, 7.0, 1033.3))).toBeCloseTo(0.0333, 6);
    expect(c.next(pm(5080, 3, 7.0, 1066.7))).toBeCloseTo(0.0667, 6);
    expect(c.source).toBe("captureTime");
    expect(c.fellBack).toBe(true);
  });

  it("falls back to now when mediaTime is stuck and there is no captureTime", () => {
    const c = new FrameClock();
    expect(c.next(pm(5000, 1, 7.0))).toBe(0);
    expect(c.next(pm(5040, 2, 7.0))).toBeCloseTo(0.04, 9);
    expect(c.next(pm(5100, 3, 7.0))).toBeCloseTo(0.1, 9);
    expect(c.source).toBe("now");
    expect(c.fellBack).toBe(true);
  });

  it("returns null for a repeated presentedFrames even if mediaTime changed", () => {
    const c = new FrameClock();
    c.next(pm(0, 5, 1.0, 100));
    expect(c.next(pm(10, 5, 1.5, 110))).toBeNull();
    expect(c.source).toBe("mediaTime");
    expect(c.fellBack).toBe(false);
    expect(c.next(pm(40, 6, 1.5, 140))).toBeCloseTo(0.5, 9);
  });

  it("uses captureTime from the first frame when mediaTime is absent", () => {
    const c = new FrameClock();
    expect(c.next(pm(0, 1, undefined, 500))).toBe(0);
    expect(c.next(pm(30, 2, undefined, 533))).toBeCloseTo(0.033, 9);
    expect(c.source).toBe("captureTime");
    expect(c.fellBack).toBe(false);
  });

  it("falls back to now without a jump when captureTime is stuck but frames are presented", () => {
    const c = new FrameClock();
    c.next(pm(0, 1, undefined, 500));
    expect(c.next(pm(30, 2, undefined, 533))).toBeCloseTo(0.033, 9);
    expect(c.next(pm(60, 3, undefined, 533))).toBeCloseTo(0.063, 9);
    expect(c.next(pm(90, 4, undefined, 600))).toBeCloseTo(0.093, 9); // for good
    expect(c.source).toBe("now");
    expect(c.fellBack).toBe(true);
  });

  it("falls back to now when captureTime goes backwards", () => {
    const c = new FrameClock();
    c.next(pm(0, 1, undefined, 500));
    expect(c.next(pm(30, 2, undefined, 490))).toBeCloseTo(0.03, 9);
    expect(c.source).toBe("now");
  });

  it("falls back to now for good when captureTime disappears", () => {
    const c = new FrameClock();
    c.next(pm(0, 1, undefined, 500));
    expect(c.next(pm(30, 2))).toBeCloseTo(0.03, 9);
    expect(c.next(pm(60, 3, undefined, 600))).toBeCloseTo(0.06, 9);
    expect(c.source).toBe("now");
    expect(c.fellBack).toBe(true);
  });

  it("goes straight to now when mediaTime and captureTime are both stuck", () => {
    const c = new FrameClock();
    expect(c.next(pm(5000, 1, 7.0, 1000))).toBe(0);
    expect(c.next(pm(5040, 2, 7.0, 1000))).toBeCloseTo(0.04, 9);
    expect(c.next(pm(5080, 3, 7.0, 1000))).toBeCloseTo(0.08, 9);
    expect(c.source).toBe("now");
  });

  it("starts on captureTime without a jump when it first appears at the switch", () => {
    const c = new FrameClock();
    c.next(pm(5000, 1, 7.0));
    expect(c.next(pm(5040, 2, 7.0, 1040))).toBeCloseTo(0.04, 9);
    expect(c.next(pm(5090, 3, 7.0, 1073))).toBeCloseTo(0.073, 9);
    expect(c.source).toBe("captureTime");
  });

  it("drops a repeated captureTime when there is no presentedFrames", () => {
    const c = new FrameClock();
    const cm = (now: number, captureTime: number) => ({ now, captureTime, width: 720, height: 1280 });
    c.next(cm(0, 500));
    expect(c.next(cm(30, 500))).toBeNull();
    expect(c.source).toBe("captureTime");
  });

  it("keeps going when the presentedFrames count restarts, whichever clock is in use", () => {
    const media = new FrameClock();
    media.next(pm(0, 9000, 1.0));
    expect(media.next(pm(40, 1, 1.04))).toBeCloseTo(0.04, 9);
    expect(media.next(pm(45, 1, 1.05))).toBeNull(); // still a duplicate
    expect(media.next(pm(80, 2, 1.08))).toBeCloseTo(0.08, 9);
    expect(media.source).toBe("mediaTime");

    const now = new FrameClock(); // iPhone: mediaTime stuck
    now.next(pm(0, 9000, 7.0));
    now.next(pm(40, 9001, 7.0));
    expect(now.next(pm(3040, 1, 7.0))).toBeCloseTo(3.04, 9); // the gap is kept
    expect(now.next(pm(3080, 2, 7.0))).toBeCloseTo(3.08, 9);
  });

  it("continues without a jump when mediaTime restarts with the count", () => {
    const c = new FrameClock();
    c.next(pm(0, 9000, 300));
    expect(c.next(pm(40, 1, 0))).toBeCloseTo(0.04, 9);
    expect(c.next(pm(80, 2, 0.04))).toBeCloseTo(0.08, 9);
    expect(c.source).toBe("now");
  });

  it("still drops a repeated presentedFrames after falling back", () => {
    const c = new FrameClock();
    c.next(pm(0, 1, 7.0));
    c.next(pm(40, 2, 7.0));
    expect(c.next(pm(60, 2, 7.0))).toBeNull();
    expect(c.next(pm(80, 3, 7.0))).toBeCloseTo(0.08, 9);
  });
});
