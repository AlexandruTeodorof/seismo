import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import type { SessionAnalysis } from "../capture/analyzeSession";
import type { Session } from "../capture/session";
import { placements, type PlannedStep } from "../capture/poses";
import type { MpHand, RecordedFrame } from "../capture/types";
import type { HandMetrics } from "../dsp/analyze";
import { Store } from "../store/store";
import { onGhost } from "../test/hand";
import { testMeta } from "../test/meta";
import { ScanController, type ScanDeps } from "./scanController";

const W = 720, H = 1280; // the phone upright
const FPS = 30;
const DURATION_S = 3;
const measured = { valid: true } as unknown as HandMetrics;

let store: Store;
let name = 0;
let scanId: string;
let t = 0; // the frame clock, restarted at each recording's t = 0
let ctrl: ScanController;
let analyse: Mock<(s: Session) => Promise<SessionAnalysis>>;
const cues: string[] = [];

beforeEach(async () => {
  store = new Store(`ctrl-${name++}`);
  scanId = (await store.startScan({ rating: 5, comment: "", lastMedication: null, durationS: DURATION_S, pointing: "together" })).id;
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance", "Date"] });
  cues.length = 0;
  analyse = vi.fn(async (): Promise<SessionAnalysis> => ({
    left: measured, right: measured, aborted: null, framing: { left: { size: 0.2, palm: 0.8 }, right: { size: 0.2, palm: 0.8 } },
  }));
  ctrl = controller();
});
afterEach(async () => {
  await ctrl.settled();
  vi.useRealTimers();
  store.close();
});

function controller(pointing: "together" | "each" = "together", onChange?: () => void) {
  const deps: ScanDeps = {
    store,
    analyse,
    cue: (text) => cues.push(text),
    lang: () => "en",
    meta: (durationS) => ({ ...testMeta(), createdAt: new Date().toISOString(), imageWidth: W, imageHeight: H, plannedDurationS: durationS }),
    endPatch: () => ({}),
    resetTracking: () => (t = 0),
    inputMirrored: false,
    nowS: () => performance.now() / 1000,
  };
  return new ScanController(scanId, DURATION_S, pointing, deps, onChange);
}

/** The hands a step asks for, on their ghosts, as MediaPipe gives them. */
const onTheGhost = (step: PlannedStep): MpHand[] =>
  placements(step, W, H).map((p) => {
    const { xy } = onGhost(p, W / H);
    return { mpLabel: p.hand === "left" ? "Left" : "Right", score: 0.9, xy };
  });

/** Frames at FPS for this long, advancing the clocks. */
function feed(seconds: number, hands: () => MpHand[]): void {
  for (let i = 0; i < Math.round(seconds * FPS); i++) {
    vi.advanceTimersByTime(1000 / FPS);
    t += 1 / FPS;
    const f: RecordedFrame = { tS: t, times: null, hands: hands() };
    ctrl.onFrame(f, W, H);
  }
}

/** Taps record and holds the hand on the ghost until the step is recorded. */
function recordStep(): void {
  const step = ctrl.view().step;
  ctrl.record(W, H);
  feed(1.2 + 4 + DURATION_S + 0.5, () => onTheGhost(step));
}

describe("ScanController", () => {
  it("goes through the 7 steps in order, saving and analysing each", async () => {
    const seen: string[] = [];
    for (let i = 0; i < 7; i++) {
      const v = ctrl.view();
      expect(v.phase).toBe("ready");
      seen.push(`${v.step.pose}:${v.step.hand}`);
      recordStep();
    }
    expect(ctrl.view().phase).toBe("done");
    expect(seen).toEqual(["fingers_up:right", "fingers_up:left", "arm_out:right", "arm_out:left", "pointing:both", "rest:right", "rest:left"]);
    await ctrl.settled();
    const steps = (await store.history()).scans[0]!.steps;
    expect(steps.map((s) => `${s.pose}:${s.hand}:${s.orientation}:${s.aborted}`)).toEqual(seen.map((s) => `${s}:portrait:null`));
    expect(steps[4]!.result!.hands).toEqual({ right: { result: measured, framing: { size: 0.2, palm: 0.8 } }, left: { result: measured, framing: { size: 0.2, palm: 0.8 } } });
    expect(ctrl.view().outcomes.every((o) => o?.kind === "saved")).toBe(true);
    // one hand asked for: its recording says so; both: none
    const guides = analyse.mock.calls.map(([s]) => s.meta.guide);
    expect(guides).toEqual(["right", "left", "right", "left", undefined, "right", "left"]);
  });

  it("waits for the hand on the ghost, then counts down and records", () => {
    ctrl.record(W, H);
    expect(ctrl.view().phase).toBe("waiting");
    feed(2, () => []);
    expect(ctrl.view()).toMatchObject({ phase: "waiting", hint: { hint: "show", hand: "right" }, matched: false });
    feed(0.5, () => onTheGhost(ctrl.view().step));
    expect(ctrl.view()).toMatchObject({ phase: "waiting", hint: { hint: "hold" }, matched: true });
    feed(0.6, () => onTheGhost(ctrl.view().step));
    expect(ctrl.view().phase).toBe("countdown");
    expect(cues).toEqual(["Hold"]);
    feed(4.2, () => onTheGhost(ctrl.view().step));
    expect(ctrl.view().phase).toBe("recording");
    expect(ctrl.view().elapsedS).toBeGreaterThan(0);
  });

  it("shows when the hand is lost during the recording", () => {
    ctrl.record(W, H);
    feed(1.2 + 4.5, () => onTheGhost(ctrl.view().step));
    expect(ctrl.view().phase).toBe("recording");
    feed(1, () => []);
    expect(ctrl.view().hint).toEqual({ hint: "lost", hand: "right" });
    feed(0.2, () => onTheGhost(ctrl.view().step));
    expect(ctrl.view().hint).toBeNull();
  });

  it(`offers "start anyway", and cancel goes back to ready`, () => {
    ctrl.record(W, H);
    feed(5, () => []);
    expect(ctrl.view().canForce).toBe(false); // pose 1: 20 s
    feed(15.1, () => []);
    expect(ctrl.view().canForce).toBe(true);
    ctrl.force();
    expect(ctrl.view().phase).toBe("countdown");
    ctrl.cancel();
    expect(ctrl.view().phase).toBe("ready");
  });

  it("skips a step, marks it, and can do it later", async () => {
    ctrl.skip();
    expect(ctrl.view().step).toEqual({ pose: "fingers_up", hand: "left" });
    await ctrl.settled();
    expect((await store.history()).scans[0]!.skipped).toMatchObject([{ pose: "fingers_up", hand: "right" }]);
    ctrl.redo(0);
    expect(ctrl.view()).toMatchObject({ phase: "ready", step: { pose: "fingers_up", hand: "right" } });
    recordStep();
    expect(ctrl.view().step).toEqual({ pose: "fingers_up", hand: "left" }); // on with the steps not done
  });

  it("stop and redo keeps the recording, marked stopped early, and the step is ready again", async () => {
    ctrl.record(W, H);
    feed(1.2 + 4.5, () => onTheGhost(ctrl.view().step));
    ctrl.stopAndRedo();
    expect(ctrl.view()).toMatchObject({ phase: "ready", index: 0, interruption: "stopped_early" });
    await ctrl.settled();
    expect((await store.history()).scans[0]!.steps.map((s) => s.aborted)).toEqual(["stopped_early"]);
    recordStep();
    expect(ctrl.view().index).toBe(1);
  });

  it("an interruption keeps what was recorded and makes the same step ready again", async () => {
    ctrl.record(W, H);
    feed(1.2 + 4.5, () => onTheGhost(ctrl.view().step));
    ctrl.interrupt("hidden");
    expect(ctrl.view()).toMatchObject({ phase: "ready", index: 0, interruption: "hidden" });
    await ctrl.settled();
    expect((await store.history()).scans[0]!.steps.map((s) => s.aborted)).toEqual(["hidden"]);
    ctrl.record(W, H);
    expect(ctrl.view().interruption).toBeNull();
    ctrl.interrupt("resized"); // while waiting: nothing recorded
    expect(ctrl.view()).toMatchObject({ phase: "ready", interruption: "resized" });
  });

  it("never marks a recording as made after moving the phone (the button is gone: framing is checked by itself)", async () => {
    recordStep();
    recordStep();
    await ctrl.settled();
    expect((await store.history()).scans[0]!.steps.map((s) => s.phoneMoved)).toEqual([false, false]);
  });

  it("records fingers pointing one hand at a time when chosen, then rest", () => {
    ctrl = controller("each");
    for (let i = 0; i < 4; i++) ctrl.skip();
    expect(ctrl.view().step).toEqual({ pose: "pointing", hand: "right" });
    recordStep();
    expect(ctrl.view().step).toEqual({ pose: "pointing", hand: "left" });
    recordStep();
    expect(ctrl.view().step).toEqual({ pose: "rest", hand: "right" });
    ctrl.skip();
    ctrl.skip();
    expect(ctrl.view().phase).toBe("done");
  });

  it("can end early, keeping what was being recorded", async () => {
    ctrl.record(W, H);
    feed(1.2 + 4.5, () => onTheGhost(ctrl.view().step));
    ctrl.finish();
    expect(ctrl.view().phase).toBe("done");
    await ctrl.settled();
    expect((await store.history()).scans[0]!.steps).toHaveLength(1);
    expect(ctrl.view().outcomes[0]).toMatchObject({ kind: "saved", complete: false });
  });

  it("hands back a recording that could not be saved", async () => {
    const save = vi.spyOn(store, "saveStep").mockRejectedValueOnce(new Error("full"));
    recordStep();
    await ctrl.settled();
    expect(save).toHaveBeenCalledOnce();
    expect(ctrl.view().outcomes[0]).toMatchObject({ kind: "not_saved", complete: true, session: { meta: { guide: "right" } } });
  });

  it("says why when a recording ends itself because the pictures stopped", () => {
    ctrl.record(W, H);
    feed(1.2 + 4.5, () => onTheGhost(ctrl.view().step));
    vi.advanceTimersByTime((DURATION_S + 2) * 1000); // no more frames
    expect(ctrl.view()).toMatchObject({ phase: "ready", index: 0, interruption: "stalled" });
  });

  it("points at the step recorded last, even after a redo", async () => {
    recordStep(); // 0
    recordStep(); // 1
    ctrl.redo(0);
    recordStep(); // 0 again, then on to 2
    expect(ctrl.view()).toMatchObject({ index: 2, lastTry: 0 });
  });

  it("follows both hands of fingers pointing while one of them is lost", () => {
    for (let i = 0; i < 4; i++) ctrl.skip();
    const step = ctrl.view().step;
    ctrl.record(W, H);
    feed(1.2 + 4.5, () => onTheGhost(step));
    feed(1, () => onTheGhost(step).slice(1)); // only the left hand
    expect(ctrl.view().hint).toEqual({ hint: "lost", hand: "right" });
    feed(0.2, () => onTheGhost(step));
    expect(ctrl.view().hint).toBeNull();
  });

  it("redraws each second while recording, so the clock and the ring move", () => {
    let changes = 0;
    ctrl = controller("together", () => changes++);
    ctrl.record(W, H);
    while (ctrl.view().phase !== "recording") feed(0.1, () => onTheGhost(ctrl.view().step));
    const before = changes;
    feed(1.1, () => onTheGhost(ctrl.view().step));
    const first = ctrl.view().elapsedS!;
    feed(1.1, () => onTheGhost(ctrl.view().step));
    expect(ctrl.view().elapsedS!).toBeGreaterThan(first + 1);
    expect(changes - before).toBeGreaterThanOrEqual(2);
  });
});
