import { afterEach, describe, expect, it, vi } from "vitest";
import { startFrameLoop } from "./loop";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function rvfcVideo() {
  const pending: VideoFrameRequestCallback[] = [];
  const video = {
    requestVideoFrameCallback: (cb: VideoFrameRequestCallback) => pending.push(cb),
    cancelVideoFrameCallback: () => {},
  } as unknown as HTMLVideoElement;
  const fire = (t: number) => {
    const cb = pending.shift();
    cb?.(t, { mediaTime: t / 1000, width: 640, height: 480, presentedFrames: t / 10 } as VideoFrameCallbackMetadata);
  };
  return { video, pending, fire };
}

describe("startFrameLoop", () => {
  it("keeps running when onFrame throws (rVFC), logging each distinct message once", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { video, pending, fire } = rvfcVideo();
    let calls = 0;
    startFrameLoop(video, () => {
      calls++;
      throw new Error("boom");
    });
    fire(10);
    fire(20);
    fire(30);
    expect(calls).toBe(3);
    expect(pending.length).toBe(1);
    expect(err).toHaveBeenCalledTimes(1);
  });

  it("reports each distinct onFrame error once to onError", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { video, fire } = rvfcVideo();
    const seen: string[] = [];
    let n = 0;
    startFrameLoop(
      video,
      () => {
        throw new Error(n++ < 2 ? "boom" : "bang");
      },
      (e) => seen.push(e instanceof Error ? e.message : String(e)),
    );
    fire(10);
    fire(20);
    fire(30);
    fire(40);
    expect(seen).toEqual(["boom", "bang"]);
  });

  it("passes presentedFrames through from rVFC metadata", () => {
    const { video, fire } = rvfcVideo();
    const seen: (number | undefined)[] = [];
    startFrameLoop(video, (m) => seen.push(m.presentedFrames));
    fire(10);
    fire(40);
    expect(seen).toEqual([1, 4]);
  });

  it("does not re-register after stop is called inside onFrame (rVFC)", () => {
    const { video, pending, fire } = rvfcVideo();
    let stop = () => {};
    let calls = 0;
    stop = startFrameLoop(video, () => {
      calls++;
      stop();
    });
    fire(10);
    fire(20); // the callback registered before onFrame runs is a no-op once stopped
    expect(calls).toBe(1);
    expect(pending.length).toBe(0);
  });

  it("keeps running when onFrame throws (rAF fallback)", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const pending: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => pending.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const video = { currentTime: 0, videoWidth: 640, videoHeight: 480 } as unknown as HTMLVideoElement;
    let calls = 0;
    startFrameLoop(video, () => {
      calls++;
      throw new Error(`boom ${calls}`);
    });
    for (let i = 1; i <= 3; i++) {
      (video as { currentTime: number }).currentTime = i / 30;
      pending.shift()?.(0);
    }
    expect(calls).toBe(3);
    expect(pending.length).toBe(1);
    expect(err).toHaveBeenCalledTimes(3); // three distinct messages
  });
});
