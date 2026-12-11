// The camera as the lab and scan pages use it: source, hand model, frame loop, interruptions and wake lock.
import { openCamera } from "./camera";
import type { FrameClock } from "./clock";
import { createLandmarker, type Landmarker } from "./landmarker";
import { startFrameLoop } from "./loop";
import { createPipeline } from "./pipeline";
import { FrameCountMeter, RateMeter } from "./quality";
import type { FrameMeta, RecordedFrame } from "./types";
import { createWakeLock, type WakeLock } from "./wakeLock";

export type CameraError = { kind: "camera" | "file" | "model" | "frame"; error: unknown };
/** "interrupted" may come back by itself (a call, another app); "stopped" needs a new start. */
export type LostReason = "interrupted" | "stopped";

export interface CameraHooks {
  /** Every frame, including those the clock rejects (tS null). */
  onFrame(f: RecordedFrame): void;
  /** The picture changed size; tracking restarts at the new size right after this. */
  onResize(w: number, h: number): void;
  /** The source is about to be torn down; its clock and rates can still be read. */
  onStop(): void;
  onLost(reason: LostReason): void;
  onRestored(): void;
  onError(e: CameraError): void;
  /** busy, running or ready may have changed. */
  onChange(): void;
}

export interface CameraDeps {
  openCamera: typeof openCamera;
  createLandmarker: typeof createLandmarker;
  startFrameLoop: typeof startFrameLoop;
  wake: WakeLock;
}

const nowS = () => performance.now() / 1000;

export class CameraSession {
  /** What the current (or last) source is, and what the camera says about itself. */
  source: "camera" | "file" = "camera";
  readonly inputMirrored = false; // camera and file frames are raw; only the screen shows them mirrored
  facingMode: string | null = null;
  reportedFps: number | null = null;
  /** Size of the newest video frame; null before the first. */
  dims: { w: number; h: number } | null = null;

  private landmarker: Landmarker | null = null;
  private stopLoop: (() => void) | null = null;
  private stream: MediaStream | null = null;
  private objectUrl: string | null = null;
  private lost: LostReason | null = null;
  private resuming = false; // the camera is back after an interruption, but no frame has come yet
  private starting = false;
  private generation = 0; // goes up on every stop, so a start still in flight knows it was cancelled
  private lastFrameS: number | null = null;
  private callbackMeter = new RateMeter(); // loop callbacks: equals inference rate when inference is the bottleneck
  private presentedMeter = new FrameCountMeter(); // rVFC presentedFrames: the camera's own rate
  private hasPresented = false;
  private inferMeter = new RateMeter();
  private readonly deps: CameraDeps;
  private readonly pipeline;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly hooks: CameraHooks,
    deps?: CameraDeps,
  ) {
    this.deps = deps ?? { openCamera, createLandmarker, startFrameLoop, wake: createWakeLock() };
    this.pipeline = createPipeline({
      detect: (tS) => {
        if (!this.landmarker) return [];
        const hands = this.landmarker.detect(this.video, tS);
        this.inferMeter.tick(nowS());
        return hands;
      },
      onFrame: (f) => this.hooks.onFrame(f),
      onResize: (w, h) => {
        this.hooks.onResize(w, h);
        this.resetTracking(); // keep live tracking going at the new size
      },
    });
  }

  // ---- state ----
  /** A start is in flight; another one would be ignored. */
  get busy(): boolean {
    return this.starting;
  }

  /** Frames are being tracked, or would be if the camera came back. */
  get running(): boolean {
    return this.stopLoop !== null;
  }

  /** Safe to start a recording. */
  get ready(): boolean {
    return this.running && !this.busy && this.lost === null;
  }

  get delegate(): "GPU" | "CPU" | null {
    return this.landmarker?.delegate ?? null;
  }

  get gpuError(): string | null {
    return this.landmarker?.gpuError ?? null;
  }

  get clock(): Pick<FrameClock, "source" | "fellBack"> {
    return this.pipeline.clock;
  }

  /** Seconds since the newest video frame (Infinity before the first); null when not running. */
  get frameAgeS(): number | null {
    if (!this.running) return null;
    return this.lastFrameS === null ? Infinity : nowS() - this.lastFrameS;
  }

  /** Camera fps from presented frames; falls back to the callback rate where presentedFrames is unavailable. */
  cameraFps(): { fps: number; fromCallbacks: boolean } {
    const meter = this.hasPresented ? this.presentedMeter : this.callbackMeter;
    return { fps: meter.rate(nowS()), fromCallbacks: !this.hasPresented };
  }

  inferenceFps(): number {
    return this.inferMeter.rate(nowS());
  }

  // ---- control ----
  /** Opens the front camera. Call it straight from a tap (iOS): the wake lock and camera requests go out synchronously. */
  start(): Promise<void> {
    return this.run("camera", async (cancelled) => {
      const cam = await this.deps.openCamera(this.video);
      this.stream = cam.stream; // set even if cancelled, so stop() closes it
      if (cancelled()) return;
      this.watchTracks(cam.stream);
      this.facingMode = cam.settings.facingMode ?? "user";
      this.reportedFps = cam.settings.frameRate ?? null;
    });
  }

  /** Plays a video file through the same tracking (developer use). */
  startFile(file: Blob): Promise<void> {
    return this.run("file", async () => {
      this.objectUrl = URL.createObjectURL(file);
      this.video.src = this.objectUrl;
      await this.video.play();
    });
  }

  /** Closes the source; also cancels a start in flight. */
  stop(): void {
    this.generation++;
    this.hooks.onStop();
    this.deps.wake.release();
    this.stopLoop?.();
    this.stopLoop = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.lost = null;
    this.resuming = false;
    this.video.pause();
    this.video.srcObject = null;
    if (this.objectUrl) {
      this.video.removeAttribute("src");
      this.video.load();
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.landmarker?.close();
    this.landmarker = null;
    this.resetTracking();
    this.callbackMeter = new RateMeter();
    this.presentedMeter = new FrameCountMeter();
    this.hasPresented = false;
    this.inferMeter = new RateMeter();
    this.dims = null;
    this.lastFrameS = null;
    this.hooks.onChange();
  }

  /** Restarts the frame clock: the next frame is t = 0. */
  resetTracking(): void {
    this.pipeline.reset();
  }

  // ---- internals ----
  private async run(source: "camera" | "file", open: (cancelled: () => boolean) => Promise<void>): Promise<void> {
    if (this.starting) return;
    this.starting = true;
    try {
      this.stop();
      const generation = this.generation;
      const cancelled = () => this.generation !== generation;
      const fail = (e: CameraError) => {
        const report = !cancelled(); // whoever stopped it doesn't want to hear about it
        this.stop(); // don't leave the camera or the screen on
        if (report) this.hooks.onError(e);
      };
      this.deps.wake.hold();
      this.source = source;
      this.facingMode = null;
      this.reportedFps = null;
      try {
        await open(cancelled);
      } catch (error) {
        fail({ kind: source, error });
        return;
      }
      if (cancelled()) {
        this.stop(); // close what opened too late
        return;
      }
      let landmarker: Landmarker;
      try {
        landmarker = await this.deps.createLandmarker(); // fresh per source so its timestamps start clean
      } catch (error) {
        fail({ kind: "model", error });
        return;
      }
      if (cancelled()) {
        landmarker.close();
        return;
      }
      this.landmarker = landmarker;
      let frameErrorShown = false;
      this.stopLoop = this.deps.startFrameLoop(
        this.video,
        (m) => this.onVideoFrame(m),
        (error) => {
          if (frameErrorShown) return; // the first one is enough; the console has the rest
          frameErrorShown = true;
          this.hooks.onError({ kind: "frame", error });
        },
      );
    } finally {
      this.starting = false;
      this.hooks.onChange();
    }
  }

  private onVideoFrame(m: FrameMeta): void {
    this.lastFrameS = m.now / 1000;
    this.callbackMeter.tick(m.now / 1000);
    this.hasPresented = m.presentedFrames !== undefined;
    if (m.presentedFrames !== undefined) this.presentedMeter.tick(m.now / 1000, m.presentedFrames);
    this.dims = { w: m.width, h: m.height };
    if (this.resuming) {
      this.resuming = false;
      this.lost = null;
      this.hooks.onRestored();
      this.hooks.onChange();
    }
    this.pipeline.onVideoFrame(m);
  }

  /** The camera track ends or mutes when another app takes it, permission is revoked or it is unplugged. */
  private watchTracks(s: MediaStream): void {
    const lose = (reason: LostReason) => {
      if (this.stream !== s || this.lost === "stopped") return;
      this.lost = reason;
      this.resuming = false;
      this.hooks.onLost(reason);
      this.hooks.onChange();
    };
    for (const track of s.getVideoTracks()) {
      track.addEventListener("ended", () => lose("stopped"));
      track.addEventListener("mute", () => lose("interrupted"));
      track.addEventListener("unmute", () => {
        if (this.stream !== s || this.lost !== "interrupted") return;
        this.resuming = true; // the next frame proves the picture is moving again
        this.video.play().catch(() => {}); // iOS may have paused it; if this fails, the camera stays lost
      });
    }
  }
}
