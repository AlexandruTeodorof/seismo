// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { ghostPoints } from "../capture/ghost";
import type { RawHand } from "../capture/types";
import { Translator } from "../ui/i18n";
import type { ScanView } from "./scanController";
import { scanScreen, type CameraState } from "./scanScreen";

const noop = () => {};
const handlers = { record: noop, cancel: noop, stopAndRedo: noop, force: noop, skip: noop, togglePhoneMoved: noop, redo: noop, close: noop, cameraOn: noop };
const step = { pose: "fingers_up", hand: "right" } as const;
const view = (phase: ScanView["phase"]): ScanView => ({
  phase, index: 0, steps: [step], step, hint: null, matched: false, canForce: false, countdown: null,
  elapsedS: phase === "recording" ? 3 : null, durationS: 30, phoneMoved: false, outcomes: [], interruption: null, lastTry: null,
});
const live: CameraState = { ready: true, dims: { w: 720, h: 1280 }, message: null, canTurnOn: false };
const hand: RawHand = { label: "right", score: 1, xy: ghostPoints("right", 720 / 1280) };

function setup() {
  const s = scanScreen(new Translator("en"), handlers);
  const lines = s.el.querySelector<HTMLCanvasElement>(".sm-hand-lines")!;
  s.camera(live);
  s.update(view("waiting"));
  s.hands([hand]);
  return { s, lines };
}

describe("scanScreen tracking lines", () => {
  it("shows the lines while the hand is lined up", () => {
    const { lines } = setup();
    expect(lines.hidden).toBe(false);
  });

  it("hides them while recording, and new frames do not bring them back", () => {
    const { s, lines } = setup();
    s.update(view("recording"));
    expect(lines.hidden).toBe(true);
    s.hands([hand]);
    expect(lines.hidden).toBe(true);
  });

  it("hides them when the camera stops or loses its picture (no frames come to clear them)", () => {
    for (const lost of [{ ...live, message: "The camera stopped", canTurnOn: true }, { ...live, ready: false, dims: null }]) {
      const { s, lines } = setup();
      s.camera(lost);
      expect(lines.hidden).toBe(true);
      s.hands([hand]);
      expect(lines.hidden).toBe(true);
      s.camera(live); // back: shown again with the next frame
      s.hands([hand]);
      expect(lines.hidden).toBe(false);
    }
  });
});
