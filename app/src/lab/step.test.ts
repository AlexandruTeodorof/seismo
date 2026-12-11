import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session, SessionMeta } from "../capture/session";
import { StepRunner, type EndReason } from "./step";

const META: SessionMeta = {
  format: "seismo-landmarks",
  formatVersion: 2,
  algorithmVersion: "test",
  createdAt: "2026-12-06T00:00:00.000Z",
  source: "camera",
  facingMode: "user",
  imageWidth: 640,
  imageHeight: 480,
  reportedFps: 30,
  measuredCameraFps: null,
  inferenceFps: null,
  delegate: "CPU",
  clock: "mediaTime",
  clockFellBack: false,
  inputMirrored: false,
  viewMode: "mirror",
  userAgent: "test",
  aborted: null,
  plannedDurationS: null,
};

function runner() {
  const ends: { session: Session | null; reason: EndReason }[] = [];
  const cues: string[] = [];
  const step = new StepRunner({
    cue: (text) => cues.push(text),
    begin: () => {},
    meta: (durationS) => ({ ...META, plannedDurationS: durationS }),
    endPatch: () => ({}),
    end: (session, reason) => ends.push({ session, reason }),
  });
  return { step, ends, cues };
}

/** Advances the fake clock by `seconds`, feeding frames at `fps` from step time `fromS` (clock tS starts at 0). */
function feed(step: StepRunner, fromS: number, seconds: number, fps = 30): void {
  const n = Math.round(seconds * fps);
  for (let i = 0; i < n; i++) {
    vi.advanceTimersByTime(1000 / fps);
    if (!step.recording) return;
    step.onFrame({ tS: fromS + (i + 1) / fps, times: null, hands: [] });
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance", "Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("StepRunner", () => {
  it("completes with aborted null when frames reach durationS", () => {
    const { step, ends, cues } = runner();
    step.start(10, "en");
    vi.advanceTimersByTime(4000); // countdown
    expect(step.recording).toBe(true);
    feed(step, 0, 10.5);
    expect(ends).toHaveLength(1);
    expect(ends[0]!.reason).toBeNull();
    expect(ends[0]!.session!.meta.aborted).toBeNull();
    expect(ends[0]!.session!.frames.length).toBeGreaterThan(290);
    expect(cues.at(-1)).toBe("Relax");
    expect(step.active).toBe(false);
  });

  it('aborts with "stalled" when frames stop well before durationS', () => {
    const { step, ends } = runner();
    step.start(10, "en");
    vi.advanceTimersByTime(4000);
    feed(step, 0, 3); // frames stop at t = 3 s
    expect(ends).toHaveLength(0);
    vi.advanceTimersByTime(9000); // wall clock passes durationS + stall time
    expect(ends).toHaveLength(1);
    expect(ends[0]!.reason).toBe("stalled");
    expect(ends[0]!.session!.meta.aborted).toBe("stalled");
  });

  it('aborts with "stalled" when no frame ever arrives', () => {
    const { step, ends } = runner();
    step.start(5, "en");
    vi.advanceTimersByTime(4000 + 7000);
    expect(ends).toHaveLength(1);
    expect(ends[0]!.session!.meta.aborted).toBe("stalled");
  });

  it("says relax when the recording ends, not before, even if the first frame was late", () => {
    const { step, ends, cues } = runner();
    step.start(10, "en");
    vi.advanceTimersByTime(4000 + 2000); // the first frame comes 2 s late
    feed(step, 0, 9);
    expect(ends).toHaveLength(0); // wall clock is past 10 s
    expect(cues).not.toContain("Relax");
    feed(step, 9, 1.5);
    expect(ends[0]!.reason).toBeNull();
    expect(cues.filter((c) => c === "Relax")).toHaveLength(1);
  });

  it("says relax when frames stop for good", () => {
    const { step, cues } = runner();
    step.start(10, "en");
    vi.advanceTimersByTime(4000);
    feed(step, 0, 3);
    vi.advanceTimersByTime(9000);
    expect(cues.filter((c) => c === "Relax")).toHaveLength(1);
  });

  it('aborts with "stalled" when the first frame after a gap is already past the end', () => {
    const { step, ends } = runner();
    step.start(10, "en");
    vi.advanceTimersByTime(4000);
    feed(step, 0, 8);
    step.onFrame({ tS: 11, times: null, hands: [] }); // before the timer notices
    expect(ends).toHaveLength(1);
    expect(ends[0]!.reason).toBe("stalled");
    expect(ends[0]!.session!.meta.aborted).toBe("stalled");
  });

  it("keeps frames the clock rejects, without taking them for progress", () => {
    const { step, ends } = runner();
    step.start(10, "en");
    vi.advanceTimersByTime(4000);
    feed(step, 0, 3);
    for (let i = 0; i < 100; i++) {
      vi.advanceTimersByTime(90);
      step.onFrame({ tS: null, times: { now: i }, hands: [] });
    }
    expect(ends[0]!.reason).toBe("stalled");
    expect(ends[0]!.session!.frames.filter((f) => f.tS === null).length).toBeGreaterThan(50);
  });

  it('records "stopped_early" when stopped during recording', () => {
    const { step, ends } = runner();
    step.start(10, "en");
    vi.advanceTimersByTime(4000);
    feed(step, 0, 2);
    step.stop("stopped_early");
    expect(ends).toHaveLength(1);
    expect(ends[0]!.reason).toBe("stopped_early");
    expect(ends[0]!.session!.meta.aborted).toBe("stopped_early");
  });

  it("cancels during the countdown and records nothing", () => {
    const { step, ends } = runner();
    step.start(10, "en");
    vi.advanceTimersByTime(2000);
    expect(step.recording).toBe(false);
    step.stop("stopped_early");
    expect(ends).toEqual([{ session: null, reason: "cancelled" }]);
    expect(step.active).toBe(false);
  });
});
