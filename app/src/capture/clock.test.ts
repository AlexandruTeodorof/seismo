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
});
