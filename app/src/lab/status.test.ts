import { describe, expect, it } from "vitest";
import { assessQuality } from "../capture/quality";
import type { CapturedFrame } from "../capture/types";
import { formatStatus, HandQualityBuffers, type StatusSnapshot } from "./status";

function hand(label: "left" | "right") {
  const xy = new Float32Array(42);
  for (let i = 0; i < 21; i++) {
    xy[2 * i] = 0.4 + 0.01 * i;
    xy[2 * i + 1] = 0.3 + 0.02 * i;
  }
  return { label, score: 0.9, xy };
}

describe("HandQualityBuffers", () => {
  it("counts a hand partly out of the picture as missing, like the results", () => {
    const b = new HandQualityBuffers();
    const cut = hand("right");
    cut.xy[8] = -0.01;
    for (let i = 0; i <= 60; i++) b.push({ tS: i / 30, hands: [cut] }, 4 / 3, i / 30);
    expect(b.assess("right", 120, 2).issues).toEqual(["no_hand"]);
  });

  it("reports no_frames once frames stop, instead of the last good values", () => {
    const b = new HandQualityBuffers();
    const wall0 = 100; // wall clock (s) at frame tS = 0
    for (let i = 0; i <= 60; i++) {
      const f: CapturedFrame = { tS: i / 30, hands: [hand("right")] };
      b.push(f, 4 / 3, wall0 + i / 30);
    }
    expect(b.assess("right", 120, wall0 + 2.2).level).not.toBe("bad");
    expect(b.assess("left", 120, wall0 + 2.2).issues).toEqual(["no_hand"]);
    const stale = b.assess("right", 120, wall0 + 3.5);
    expect(stale.level).toBe("bad");
    expect(stale.issues).toEqual(["no_frames"]);
    expect(b.assess("left", 120, wall0 + 3.5).issues).toEqual(["no_frames"]);
  });

  it("reports no_frames before the first frame", () => {
    expect(new HandQualityBuffers().assess("left", null, 5).issues).toEqual(["no_frames"]);
  });
});

function snap(over: Partial<StatusSnapshot>): StatusSnapshot {
  const q = assessQuality([], null, 0);
  return {
    source: "camera",
    videoW: 640,
    videoH: 480,
    delegate: "GPU",
    clock: "mediaTime",
    fellBack: false,
    reportedFps: 30,
    cameraFps: 30,
    cameraFromCallbacks: false,
    inferenceFps: 29,
    frameAgeS: 0.03,
    luma: 120,
    left: q,
    right: q,
    step: "idle",
    ...over,
  };
}

describe("formatStatus", () => {
  it("shows rates while frames arrive", () => {
    const text = formatStatus(snap({}));
    expect(text).toContain("camera 30.0");
    expect(text).not.toContain("no frames");
  });
  it('shows "no frames" instead of frozen rates when the newest frame is over 1 s old', () => {
    const text = formatStatus(snap({ frameAgeS: 2.5 }));
    expect(text).toContain("no frames");
    expect(text).not.toContain("camera 30.0");
  });
  it("shows the GPU failure reason with the delegate", () => {
    expect(formatStatus(snap({ delegate: "CPU (GPU failed: no WebGL)" }))).toContain("delegate: CPU (GPU failed: no WebGL)");
  });
});
