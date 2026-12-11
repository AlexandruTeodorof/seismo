import { describe, expect, it, vi } from "vitest";
import { CameraSession, type CameraError } from "./cameraSession";
import type { Landmarker } from "./landmarker";
import type { FrameMeta } from "./types";

const flush = () => new Promise((r) => setTimeout(r, 0));

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}

function fakeStream() {
  const on: Record<string, () => void> = {};
  const track = { stop: vi.fn(), addEventListener: (t: string, f: () => void) => (on[t] = f) };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
  return { stream, track, fire: (t: string) => on[t]!() };
}

function fakeLandmarker() {
  return { delegate: "GPU", gpuError: null, detect: vi.fn(() => []), close: vi.fn() } satisfies Landmarker;
}

function setup() {
  const log: string[] = [];
  const errors: CameraError[] = [];
  const cam = fakeStream();
  const landmarker = fakeLandmarker();
  const video = {
    play: vi.fn(async () => {}),
    pause: vi.fn(),
    load: vi.fn(),
    removeAttribute: vi.fn(),
    srcObject: null,
  } as unknown as HTMLVideoElement;
  let emit: (m: FrameMeta) => void = () => {};
  let loopError: (e: unknown) => void = () => {};
  const stopLoop = vi.fn(() => log.push("loop stopped"));
  const wake = { hold: vi.fn(), release: vi.fn() };
  const deps = {
    openCamera: vi.fn(async () => ({ stream: cam.stream, settings: { facingMode: "user", frameRate: 60 } as MediaTrackSettings })),
    createLandmarker: vi.fn(async (): Promise<Landmarker> => landmarker),
    startFrameLoop: vi.fn((_v: HTMLVideoElement, f: (m: FrameMeta) => void, onError?: (e: unknown) => void) => {
      emit = f;
      if (onError) loopError = onError;
      return stopLoop;
    }),
    wake,
  };
  const session: CameraSession = new CameraSession(
    video,
    {
      onFrame: (f) => log.push(f.tS === null ? "rejected frame" : `frame ${f.tS.toFixed(1)}`),
      onResize: (w, h) => log.push(`resize ${w}x${h}`),
      onStop: () => log.push(`stop ${session.clock.source}`),
      onLost: (why) => log.push(`lost ${why}`),
      onRestored: () => log.push("restored"),
      onError: (e) => errors.push(e),
      onChange: () => {},
    },
    deps,
  );
  const frame = (t: number, w = 1280, h = 720, presentedFrames?: number) =>
    emit({ now: t * 1000, mediaTime: t, presentedFrames, width: w, height: h });
  return { cam, deps, errors, frame, landmarker, log, loopError: (e: unknown) => loopError(e), session, stopLoop, video, wake };
}

async function started() {
  const s = setup();
  await s.session.start();
  s.log.length = 0;
  return s;
}

describe("camera session: start", () => {
  it("opens the camera, loads the model and delivers frames", async () => {
    const s = setup();
    const p = s.session.start();
    expect(s.wake.hold).toHaveBeenCalledTimes(1); // synchronously: iOS wants it inside the tap
    expect(s.deps.openCamera).toHaveBeenCalledTimes(1);
    expect(s.session.busy).toBe(true);
    expect(s.session.ready).toBe(false);
    await p;
    expect(s.session).toMatchObject({ busy: false, running: true, ready: true, source: "camera", facingMode: "user", reportedFps: 60 });
    s.frame(5);
    s.frame(5.5);
    expect(s.log.slice(-2)).toEqual(["frame 0.0", "frame 0.5"]);
    expect(s.session.dims).toEqual({ w: 1280, h: 720 });
  });

  it("ignores a second start while the first is in flight", async () => {
    const s = setup();
    const p = s.session.start();
    await s.session.start();
    await p;
    expect(s.deps.openCamera).toHaveBeenCalledTimes(1);
  });

  it("lets the screen sleep when the camera fails to open", async () => {
    const s = setup();
    const error = new DOMException("", "NotAllowedError");
    s.deps.openCamera.mockRejectedValue(error);
    await s.session.start();
    expect(s.errors).toEqual([{ kind: "camera", error }]);
    expect(s.wake.release.mock.invocationCallOrder.at(-1)).toBeGreaterThan(s.wake.hold.mock.invocationCallOrder.at(-1)!);
    expect(s.session.busy).toBe(false);
  });

  it("closes the camera when the model fails to load", async () => {
    const s = setup();
    s.deps.createLandmarker.mockRejectedValue(new Error("x"));
    await s.session.start();
    expect(s.errors.map((e) => e.kind)).toEqual(["model"]);
    expect(s.cam.track.stop).toHaveBeenCalled();
    expect(s.session.running).toBe(false);
  });

  it("closes the old source before opening a new one", async () => {
    const s = await started();
    await s.session.start();
    expect(s.cam.track.stop).toHaveBeenCalledTimes(1);
    expect(s.landmarker.close).toHaveBeenCalledTimes(1);
    expect(s.stopLoop).toHaveBeenCalledTimes(1);
  });

  it("plays a video file through the same path", async () => {
    const s = setup();
    await s.session.startFile(new Blob(["x"]));
    expect(s.session).toMatchObject({ ready: true, source: "file", facingMode: null, reportedFps: null });
    expect(s.video.src).toMatch(/^blob:/);
    s.session.stop();
    expect(s.video.removeAttribute).toHaveBeenCalledWith("src");
  });

  it("reports a video file that cannot play", async () => {
    const s = setup();
    vi.mocked(s.video.play).mockRejectedValue(new Error("bad"));
    await s.session.startFile(new Blob(["x"]));
    expect(s.errors.map((e) => e.kind)).toEqual(["file"]);
    expect(s.session.running).toBe(false);
  });
});

describe("camera session: stop", () => {
  it("tells the page first, while the clock can still be read, then tears down", async () => {
    const s = await started();
    s.frame(0);
    s.frame(0); // duplicate
    s.session.stop();
    expect(s.log).toEqual(["frame 0.0", "rejected frame", "stop mediaTime", "loop stopped"]);
    expect(s.cam.track.stop).toHaveBeenCalled();
    expect(s.landmarker.close).toHaveBeenCalled();
    expect(s.session).toMatchObject({ running: false, ready: false, dims: null, frameAgeS: null });
  });

  it("stopped while the camera opens: closes the camera that arrives late", async () => {
    const s = setup();
    const d = deferred<{ stream: MediaStream; settings: MediaTrackSettings }>();
    s.deps.openCamera.mockReturnValue(d.promise);
    const p = s.session.start();
    s.session.stop();
    d.resolve({ stream: s.cam.stream, settings: {} });
    await p;
    expect(s.cam.track.stop).toHaveBeenCalled();
    expect(s.deps.createLandmarker).not.toHaveBeenCalled();
    expect(s.session).toMatchObject({ running: false, busy: false });
  });

  it("stopped while the camera opens: its failure is not reported", async () => {
    const s = setup();
    const d = deferred<{ stream: MediaStream; settings: MediaTrackSettings }>();
    s.deps.openCamera.mockReturnValue(d.promise);
    const p = s.session.start();
    s.session.stop();
    s.video.srcObject = s.cam.stream; // set by openCamera before it failed
    d.reject(new DOMException("", "AbortError"));
    await p;
    expect(s.errors).toEqual([]);
    expect(s.video.srcObject).toBeNull();
  });

  it("stopped while the model loads: closes the model that arrives late", async () => {
    const s = setup();
    const d = deferred<Landmarker>();
    s.deps.createLandmarker.mockReturnValue(d.promise);
    const p = s.session.start();
    await flush();
    s.session.stop();
    d.resolve(s.landmarker);
    await p;
    expect(s.landmarker.close).toHaveBeenCalled();
    expect(s.deps.startFrameLoop).not.toHaveBeenCalled();
    expect(s.session.running).toBe(false);
  });
});

describe("camera session: interruptions", () => {
  it("is ready again only once a new frame arrives after the camera comes back", async () => {
    const s = await started();
    vi.mocked(s.video.play).mockClear();
    s.cam.fire("mute");
    expect(s.session).toMatchObject({ ready: false, running: true });
    s.frame(0); // a leftover frame, before the camera is back
    expect(s.session.ready).toBe(false);
    s.cam.fire("unmute");
    expect(s.video.play).toHaveBeenCalledTimes(1); // iOS may have paused the picture
    expect(s.session.ready).toBe(false);
    s.frame(1);
    expect(s.session.ready).toBe(true);
    s.frame(2);
    expect(s.log).toEqual(["lost interrupted", "frame 0.0", "restored", "frame 1.0", "frame 2.0"]);
  });

  it("stays not ready when the picture cannot be restarted", async () => {
    const s = await started();
    vi.mocked(s.video.play).mockRejectedValue(new DOMException("", "NotAllowedError"));
    s.cam.fire("mute");
    s.cam.fire("unmute");
    await flush();
    expect(s.session.ready).toBe(false);
    expect(s.log).toEqual(["lost interrupted"]);
  });

  it("waits again when interrupted a second time before a frame arrives", async () => {
    const s = await started();
    s.cam.fire("mute");
    s.cam.fire("unmute");
    s.cam.fire("mute");
    s.frame(0);
    expect(s.session.ready).toBe(false);
  });

  it("stays not ready once the camera has ended, until restarted", async () => {
    const s = await started();
    s.cam.fire("ended");
    s.cam.fire("mute");
    s.cam.fire("unmute");
    expect(s.session.ready).toBe(false);
    expect(s.log).toEqual(["lost stopped"]);
    await s.session.start();
    expect(s.session.ready).toBe(true);
  });

  it("is already not ready when the page is told", async () => {
    const s = await started();
    const ready: boolean[] = [];
    s.log.push = () => ready.push(s.session.ready);
    s.cam.fire("ended");
    expect(ready).toEqual([false]);
  });

  it("ignores events from a camera that was replaced", async () => {
    const s = await started();
    const old = s.cam.fire;
    s.session.stop();
    s.log.length = 0;
    old("mute");
    expect(s.log).toEqual([]);
  });

  it("ended while the model loads: not ready once loaded", async () => {
    const s = setup();
    const d = deferred<Landmarker>();
    s.deps.createLandmarker.mockReturnValue(d.promise);
    const p = s.session.start();
    await flush();
    s.cam.fire("ended");
    d.resolve(s.landmarker);
    await p;
    expect(s.session.ready).toBe(false);
  });
});

describe("camera session: tracking", () => {
  it("reports a resize, then keeps tracking at the new size from t = 0", async () => {
    const s = await started();
    s.frame(0);
    s.frame(0.5, 720, 1280);
    s.frame(0.6, 720, 1280);
    expect(s.log).toEqual(["frame 0.0", "resize 720x1280", "frame 0.0"]);
  });

  it("restarts the clock on resetTracking", async () => {
    const s = await started();
    s.frame(0);
    s.frame(1);
    s.session.resetTracking();
    s.frame(2);
    expect(s.log).toEqual(["frame 0.0", "frame 1.0", "frame 0.0"]);
  });

  it("takes the camera rate from presented frames when there are any", async () => {
    const s = await started();
    s.frame(0);
    expect(s.session.cameraFps().fromCallbacks).toBe(true);
    s.frame(0.1, 1280, 720, 1);
    expect(s.session.cameraFps().fromCallbacks).toBe(false);
  });

  it("reports only the first frame error of a source", async () => {
    const s = await started();
    s.loopError(new Error("a"));
    s.loopError(new Error("b"));
    expect(s.errors).toEqual([{ kind: "frame", error: new Error("a") }]);
  });
});
