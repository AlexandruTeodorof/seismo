import { describe, expect, it } from "vitest";
import { detectJerks } from "./jerks";
import { resampleUniform } from "./resample";
import { addNoise, dropFrames, injectJerks, sine } from "./synth";
import type { Sig } from "./synth";

function run(s: Sig) {
  const r = resampleUniform(s.t, s.x);
  return detectJerks(r, r.sourceFps);
}
const base = () => addNoise(sine({ hz: 5, amp: 1, durationS: 60, fps: 60 }), 0.05, 3);
const times = [10, 25, 40, 55];

describe("detectJerks", () => {
  it("finds no jerks in a noisy sine", () => {
    expect(run(base()).events).toHaveLength(0);
  });

  it("finds four injected jerks", () => {
    const out = run(injectJerks(base(), { timesS: times, amp: 5, durationMs: 60 }));
    expect(out.events).toHaveLength(4);
    out.events.forEach((e, k) => expect(Math.abs(e.tS - times[k]!)).toBeLessThan(0.1));
    expect(Math.abs(out.perMinute - 4)).toBeLessThan(0.1);
  });

  it("rejects a slow 400 ms step", () => {
    const out = run(injectJerks(base(), { timesS: [30], amp: 30, durationMs: 400 }));
    expect(out.events).toHaveLength(0);
  });

  it("rejects a slow 400 ms movement split by a clear gap", () => {
    const s = injectJerks(base(), { timesS: [30], amp: 30, durationMs: 400 });
    const mid = 30.2;
    // Three dropped frames leave a 4/60 s interval, a clear gap (> 2.5 x median), so the run splits into halves under 150 ms.
    expect(run(dropFrames(s, { fromS: mid - 1.5 / 60, toS: mid + 1.5 / 60 })).events).toHaveLength(0);
  });

  it("ignores a jerk inside a dropped-frame gap", () => {
    const s = dropFrames(injectJerks(base(), { timesS: times, amp: 5, durationMs: 60 }), {
      fromS: 24,
      toS: 26,
    });
    expect(run(s).events).toHaveLength(3);
  });

  it("returns empty for a short signal", () => {
    const r = resampleUniform(Float64Array.from([0, 0.1, 0.2]), Float64Array.from([0, 1, 0]));
    expect(detectJerks(r, 30)).toEqual({ events: [], perMinute: 0 });
  });
});
