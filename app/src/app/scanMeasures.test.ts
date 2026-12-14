// End to end: a whole scan through the app, with the real analysis (the lab's analyzeSession, as the worker runs it).
// A synthetic tremor goes in; the saved results must hold the same numbers the lab gives for the same recording.
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeSession, type HandResult } from "../capture/analyzeSession";
import { placements, type PlannedStep } from "../capture/poses";
import type { MpHand, RecordedFrame } from "../capture/types";
import type { HandMetrics } from "../dsp/analyze";
import { ALGORITHM_VERSION } from "../dsp/types";
import { Store } from "../store/store";
import { onGhost } from "../test/hand";
import { testMeta } from "../test/meta";
import { ScanController } from "./scanController";

const W = 720, H = 1280; // the phone upright
const FPS = 30;
const DURATION_S = 30; // the real step length: the comparison window is 2 to 29.5 s
const TREMOR_HZ = 6;
const TREMOR_AMP = 0.004; // of the picture's height, at the tips of fingers III to V (the right hand only)

let store: Store;
let n = 0;
let t = 0;
let ctrl: ScanController;

beforeEach(() => {
  store = new Store(`measures-${n++}`);
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance", "Date"] });
});
afterEach(async () => {
  await ctrl.settled();
  vi.useRealTimers();
  store.close();
});

/** The step's hands on their ghosts; the right hand's fingers III to V shake, the index (the control) stays still. */
function hands(step: PlannedStep, timeS: number): MpHand[] {
  return placements(step, W, H).map((p) => {
    const { xy } = onGhost(p, W / H);
    if (p.hand === "right") {
      const dy = TREMOR_AMP * Math.sin(2 * Math.PI * TREMOR_HZ * timeS);
      for (const tip of [12, 16, 20]) xy[2 * tip + 1]! += dy; // middle, ring, little tips
    }
    return { mpLabel: p.hand === "left" ? "Left" : "Right", score: 0.9, xy };
  });
}

function feed(seconds: number, step: PlannedStep): void {
  for (let i = 0; i < Math.round(seconds * FPS); i++) {
    vi.advanceTimersByTime(1000 / FPS);
    t += 1 / FPS;
    const f: RecordedFrame = { tS: t, times: null, hands: hands(step, t) };
    ctrl.onFrame(f, W, H);
  }
}

const metrics = (r: HandResult | undefined): HandMetrics => {
  expect(r && "fingers" in r, `measured, got ${JSON.stringify(r)}`).toBe(true);
  return r as HandMetrics;
};

describe("a scan in the app measures like the lab", () => {
  it("saves, for every step, the lab's numbers for its recording, and finds the tremor", async () => {
    const scanId = (await store.startScan({ rating: 5, comment: "", lastMedication: null, durationS: DURATION_S, pointing: "together" })).id;
    ctrl = new ScanController(scanId, DURATION_S, "together", {
      store,
      analyse: async (s) => analyzeSession(s), // what analysis.worker.ts runs
      cue: () => {},
      lang: () => "en",
      meta: (durationS) => ({ ...testMeta(), createdAt: new Date().toISOString(), imageWidth: W, imageHeight: H, plannedDurationS: durationS }),
      endPatch: () => ({}),
      resetTracking: () => (t = 0),
      inputMirrored: false,
      nowS: () => performance.now() / 1000,
    });

    for (let i = 0; i < 7; i++) {
      const step = ctrl.view().step;
      ctrl.record(W, H);
      feed(1.2 + 4 + DURATION_S + 0.5, step); // line up, count down, record
      await ctrl.settled();
    }
    expect(ctrl.view().phase).toBe("done");

    const scan = (await store.history()).scans[0]!;
    expect(scan.steps).toHaveLength(7);
    const checked = { left: 0, right: 0 };
    for (const step of scan.steps) {
      expect(step.aborted).toBeNull();
      const result = step.result!;
      expect(result.algorithmVersion).toBe(ALGORITHM_VERSION);

      // the same recording, analysed as the lab does: the very same numbers
      const lab = analyzeSession((await store.getSession(step.id))!);
      for (const hand of Object.keys(result.hands) as ("left" | "right")[]) {
        expect(result.hands[hand]!.result).toEqual(lab[hand]);
        expect(result.hands[hand]!.framing).toEqual(lab.framing[hand]);
      }

      // and the numbers are right: the tremor in fingers III to V of the right hand, at its frequency
      const right = result.hands.right;
      if (right) {
        checked.right++;
        const m = metrics(right.result);
        expect(m.sourceFps).toBeCloseTo(FPS, 0);
        expect(m.missingFraction).toBe(0);
        for (const f of ["middle", "ring", "little"] as const) {
          const tip = m.fingers[f].tip!;
          expect(tip.peakHz).toBeCloseTo(TREMOR_HZ, 0);
          expect(tip.rmsAmplitude).toBeGreaterThan(0);
        }
        expect(m.fingers.index.tip?.rmsAmplitude ?? 0).toBeLessThan(m.fingers.middle.tip!.rmsAmplitude / 10); // the control stays still
      }
      const left = result.hands.left;
      if (left) {
        checked.left++;
        const m = metrics(left.result);
        expect(m.fingers.middle.tip?.rmsAmplitude ?? 0).toBeLessThan(1e-6); // the still hand: nothing measured
      }
    }
    expect(checked).toEqual({ left: 4, right: 4 }); // fingers up, arm out and rest each hand, and fingers pointing with both
  }, 60_000);
});
