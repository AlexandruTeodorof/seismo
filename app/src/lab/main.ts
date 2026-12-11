// Capture lab: wires camera / video file, landmarker, pipeline, quality, cues, recording and analysis.
import { calibrate, loadCalibration, type Calibration, type CalibrationError } from "../capture/calibration";
import { cameraErrorMessage, openCamera } from "../capture/camera";
import { FrameClock } from "../capture/clock";
import type { Lang } from "../capture/cues";
import { GUIDE_TEXT, PositionGuide } from "../capture/ghost";
import { drawGhost } from "../capture/ghostDraw";
import { createLandmarker, type Landmarker } from "../capture/landmarker";
import { startFrameLoop } from "../capture/loop";
import { drawOverlay } from "../capture/overlay";
import { createPipeline } from "../capture/pipeline";
import { FrameCountMeter, meanLuma, RateMeter } from "../capture/quality";
import type { Session, SessionMeta } from "../capture/session";
import { speak, unlockSpeech } from "../capture/speech";
import type { CapturedFrame, FrameMeta, HandLabel, RawHand } from "../capture/types";
import { ALGORITHM_VERSION } from "../dsp/types";
import { downloadSession, renderResults, type SessionAnalysis } from "./results";
import { formatStatus, HandQualityBuffers } from "./status";
import { END_TEXT, StepRunner } from "./step";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>("video");
const canvas = $<HTMLCanvasElement>("overlay");
const ctx = canvas.getContext("2d")!;
const btnCamera = $<HTMLButtonElement>("start-camera");
const fileInput = $<HTMLInputElement>("file");
const selView = $<HTMLSelectElement>("view");
const selLang = $<HTMLSelectElement>("lang");
const selDuration = $<HTMLSelectElement>("duration");
const btnRecord = $<HTMLButtonElement>("record");
const selGuide = $<HTMLSelectElement>("guide");
const btnCalibrate = $<HTMLButtonElement>("calibrate");
const calibrationEl = $<HTMLDivElement>("calibration");
const btnForce = $<HTMLButtonElement>("force");
const btnStop = $<HTMLButtonElement>("stop");
const btnExport = $<HTMLButtonElement>("export");
const cueEl = $<HTMLDivElement>("cue");
const messageEl = $<HTMLDivElement>("message");
const statusEl = $<HTMLDivElement>("status");
const resultsEl = $<HTMLDivElement>("results");

const lumaCanvas = document.createElement("canvas");
lumaCanvas.width = 64;
lumaCanvas.height = 36;
const lumaCtx = lumaCanvas.getContext("2d", { willReadFrequently: true });

// ---- source and tracking state ----
let landmarker: Landmarker | null = null;
let stopLoop: (() => void) | null = null;
let stream: MediaStream | null = null;
let objectUrl: string | null = null;
let source: SessionMeta["source"] = "camera";
let facingMode: string | null = null;
let reportedFps: number | null = null;
let callbackMeter = new RateMeter(); // loop callbacks: equals inference rate when inference is the bottleneck
let presentedMeter = new FrameCountMeter(); // rVFC presentedFrames: the camera's own rate
let hasPresented = false;
let inferMeter = new RateMeter();
let clock = new FrameClock(); // mirrors the pipeline's clock (same frames, same resets) for status and meta
let dims: { w: number; h: number } | null = null;
let lastVideoFrameS: number | null = null; // performance.now() s of the newest video frame
let recordedDims: { w: number; h: number } | null = null; // size of the step's first recorded frame
let luma: number | null = null;
let lastHands: RawHand[] = [];
const quality = new HandQualityBuffers();
let lastSession: Session | null = null;
let guide: PositionGuide | null = null; // waiting for the hand to reach the ghost, before the countdown
let ghostMatched = false;
let handLost = false;
let photoTest = false; // the current step is a photo calibration
let calibration: Calibration | null = null;

const lang = () => selLang.value as Lang;
const ghostHand = (): HandLabel | null => (photoTest ? null : selGuide.value === "off" ? null : (selGuide.value as HandLabel));
const viewMode = () => selView.value as SessionMeta["viewMode"];
const setMessage = (text: string) => (messageEl.textContent = text);

const pipeline = createPipeline({
  inputMirrored: false, // camera and file frames are raw (unmirrored)
  detect: (tS) => {
    if (!landmarker) return [];
    const hands = landmarker.detect(video, tS);
    inferMeter.tick(nowS());
    return hands;
  },
  onFrame: handleFrame,
  onResize: handleResize,
});

const nowS = () => performance.now() / 1000;

/** Camera fps from presented frames; falls back to the callback rate where presentedFrames is unavailable. */
function cameraFps(): { fps: number; fromCallbacks: boolean } {
  const t = nowS();
  return hasPresented ? { fps: presentedMeter.rate(t), fromCallbacks: false } : { fps: callbackMeter.rate(t), fromCallbacks: true };
}

function resetTracking(): void {
  pipeline.reset();
  clock = new FrameClock();
  quality.clear();
}

function onVideoFrame(m: FrameMeta): void {
  lastVideoFrameS = m.now / 1000;
  callbackMeter.tick(m.now / 1000);
  hasPresented = m.presentedFrames !== undefined;
  if (m.presentedFrames !== undefined) presentedMeter.tick(m.now / 1000, m.presentedFrames);
  dims = { w: m.width, h: m.height };
  clock.next(m); // before the pipeline so meta written from onFrame sees this frame
  pipeline.onVideoFrame(m);
}

function handleFrame(f: CapturedFrame): void {
  lastHands = f.hands;
  if (dims) quality.push(f, dims.w / dims.h, nowS());
  if (step.recording && !recordedDims && dims) recordedDims = { ...dims }; // a later change aborts "resized"
  step.onFrame(f);
  guideFrame(f.hands);
  draw();
}

// ---- ghost hand guide ----
function guideFrame(hands: RawHand[]): void {
  if (!dims) return;
  if (guide) {
    const s = guide.update(hands, dims.w / dims.h, nowS());
    ghostMatched = s.matched;
    cueEl.textContent = GUIDE_TEXT[lang()][s.hint](guide.hand);
    if (s.ready) startStep();
  } else if (step.recording && ghostHand()) {
    const lost = hands.length === 0;
    if (lost !== handLost) cueEl.textContent = lost ? GUIDE_TEXT[lang()].lost(ghostHand()!) : "";
    handLost = lost;
  }
}

function startStep(durationS = Number(selDuration.value)): void {
  guide = null;
  handLost = false;
  step.start(durationS, lang());
  updateButtons();
}

/** Ends the positioning phase without recording; true if there was one. */
function cancelGuide(): boolean {
  if (!guide) return false;
  guide = null;
  ghostMatched = false;
  cueEl.textContent = "";
  updateButtons();
  return true;
}

function handleResize(w: number, h: number): void {
  cancelGuide();
  if (step.active) step.stop("resized");
  else setMessage(`Video size changed to ${w}x${h}.`);
  resetTracking(); // keep live tracking going at the new size (also resets the mirror clock)
}

function draw(): void {
  if (dims && (canvas.width !== dims.w || canvas.height !== dims.h)) {
    canvas.width = dims.w;
    canvas.height = dims.h;
  }
  const hand = ghostHand();
  if (hand && step.recording) {
    drawOverlay(ctx, [], "outline", null); // measuring: only the still ghost, no live hand
    drawGhost(ctx, hand, true);
    return;
  }
  drawOverlay(ctx, lastHands, viewMode(), step.countdown);
  if (hand && stopLoop) drawGhost(ctx, hand, ghostMatched || step.active);
}

// ---- recording step ----
const round1 = (v: number) => Math.round(v * 10) / 10;
const step = new StepRunner({
  cue(text, lang) {
    cueEl.textContent = text;
    speak(text, lang); // false only means "no voice this time"; the text is always shown
  },
  begin() {
    resetTracking();
    recordedDims = null;
  },
  meta: (durationS) => ({
    format: "seismo-landmarks",
    formatVersion: 1,
    algorithmVersion: ALGORITHM_VERSION,
    createdAt: new Date().toISOString(),
    source,
    facingMode,
    imageWidth: dims?.w ?? video.videoWidth,
    imageHeight: dims?.h ?? video.videoHeight,
    reportedFps,
    measuredCameraFps: null,
    inferenceFps: null,
    delegate: landmarker?.delegate ?? "CPU",
    clock: "mediaTime",
    viewMode: ghostHand() ? "outline" : viewMode(),
    guide: ghostHand() ?? undefined,
    photoTest: photoTest || undefined,
    calibration: photoTest ? undefined : (calibration ?? undefined),
    userAgent: navigator.userAgent,
    aborted: null,
    plannedDurationS: durationS,
  }),
  endPatch: () => ({
    ...(recordedDims ? { imageWidth: recordedDims.w, imageHeight: recordedDims.h } : {}),
    measuredCameraFps: round1(cameraFps().fps),
    inferenceFps: round1(inferMeter.rate(nowS())),
    clock: clock.source,
  }),
  end(session, reason) {
    ghostMatched = false;
    photoTest = false;
    updateButtons();
    if (reason !== null) cueEl.textContent = "";
    if (!session) {
      setMessage(END_TEXT.cancelled);
      return;
    }
    if (session.meta.aborted !== null) setMessage(END_TEXT[session.meta.aborted]);
    lastSession = session;
    updateButtons();
    analyse(session);
  },
});

// ---- analysis worker ----
const worker = new Worker(new URL("../capture/analysis.worker.ts", import.meta.url), { type: "module" });
const pending: Session[] = []; // the worker answers in order
worker.onmessage = (e: MessageEvent<{ result?: SessionAnalysis; error?: string }>) => {
  const session = pending.shift();
  if (e.data.error !== undefined) resultsEl.textContent = `Analysis failed: ${e.data.error}`;
  else if (e.data.result && session) {
    if (session.meta.photoTest) finishCalibration(session, e.data.result);
    renderResults(resultsEl, e.data.result, session);
  }
};
worker.onerror = (e) => {
  pending.length = 0;
  resultsEl.textContent = `Analysis worker failed: ${e.message}`;
};

function analyse(session: Session): void {
  pending.push(session);
  resultsEl.textContent = "Analysing…";
  worker.postMessage({ session });
}

// ---- photo calibration: kept on this device ----
const CALIBRATION_KEY = "seismo-calibration";
const CALIBRATION_HELP =
  "Show the camera a still photo of a hand, as large as your real hand, in the same light. Do not use a real hand.";
const CALIBRATION_ERROR: Record<CalibrationError, string> = {
  moved: "Not calibrated: the hand moved. Use a photo, keep the phone still and do not touch anything.",
  two_hands: "Not calibrated: use a photo with only one hand in view.",
  bad_recording: "Not calibrated: the photo test was not complete, or the hand was not tracked well enough.",
};

function showCalibration(): void {
  calibrationEl.textContent = calibration
    ? `Calibrated ${new Date(calibration.createdAt).toLocaleString()}. Repeat if the light, phone or position changes. ${CALIBRATION_HELP}`
    : `Not calibrated. ${CALIBRATION_HELP}`;
}

function finishCalibration(session: Session, result: SessionAnalysis): void {
  const c = calibrate(session, result);
  if (typeof c === "string") {
    setMessage(CALIBRATION_ERROR[c]);
    return;
  }
  calibration = c;
  showCalibration();
  try {
    localStorage.setItem(CALIBRATION_KEY, JSON.stringify(c));
    setMessage("Calibration saved.");
  } catch {
    setMessage("Calibrated, but it could not be saved: it will be lost when this page closes.");
  }
}

try {
  calibration = loadCalibration(localStorage.getItem(CALIBRATION_KEY));
} catch {
  // storage is blocked: calibrate again in this visit
}
showCalibration();

// ---- sources ----
function warmVoices(): void {
  try {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
  } catch {
    // speech is optional
  }
}

// ---- screen wake lock: held while a source is active (progressive enhancement) ----
let wantWake = false;
let wake: WakeLockSentinel | null = null;
let wakePending = false;

function requestWake(): void {
  if (!wantWake || wake || wakePending || document.visibilityState !== "visible" || !navigator.wakeLock) return;
  wakePending = true;
  navigator.wakeLock
    .request("screen")
    .then((lock) => {
      if (!wantWake) {
        lock.release().catch(() => {});
        return;
      }
      wake = lock;
      // the browser releases it when the page is hidden; visibilitychange re-requests it
      lock.addEventListener("release", () => {
        if (wake === lock) wake = null;
      });
    })
    .catch(() => {})
    .finally(() => (wakePending = false));
}

function holdWake(): void {
  wantWake = true;
  requestWake();
}

function releaseWake(): void {
  wantWake = false;
  const w = wake;
  wake = null;
  w?.release().catch(() => {});
}

function stopSource(): void {
  cancelGuide();
  step.stop("stopped_early");
  releaseWake();
  stopLoop?.();
  stopLoop = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.pause();
  video.srcObject = null;
  if (objectUrl) {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  landmarker?.close();
  landmarker = null;
  resetTracking();
  callbackMeter = new RateMeter();
  presentedMeter = new FrameCountMeter();
  hasPresented = false;
  inferMeter = new RateMeter();
  dims = null;
  lastVideoFrameS = null;
  lastHands = [];
  updateButtons();
}

/** The camera track ended or was muted (another app took it, permission revoked, device unplugged). */
function cameraLost(text: string): void {
  const wasRecording = step.recording;
  const wasActive = step.active;
  cancelGuide();
  step.stop("stalled");
  setMessage([text, wasRecording ? END_TEXT.stalled : wasActive ? END_TEXT.cancelled : ""].join(" ").trim());
}

const CAMERA_INTERRUPTED = "The camera was interrupted.";
function watchTracks(s: MediaStream): void {
  for (const track of s.getVideoTracks()) {
    track.addEventListener("ended", () => {
      if (stream === s) cameraLost("The camera stopped.");
    });
    track.addEventListener("mute", () => {
      if (stream === s) cameraLost(CAMERA_INTERRUPTED);
    });
    track.addEventListener("unmute", () => {
      if (stream === s && messageEl.textContent?.startsWith(CAMERA_INTERRUPTED)) setMessage("");
    });
  }
}

async function startTracking(): Promise<void> {
  try {
    landmarker = await createLandmarker(); // fresh per source so its timestamps start clean
  } catch (e) {
    const why = e instanceof Error ? e.message : e instanceof Event ? `a file failed to load (${e.type})` : String(e);
    const msg = `Could not load the hand model: ${why}`;
    stopSource(); // don't leave the camera running without a loop
    setMessage(msg);
    return;
  }
  let frameErrorShown = false;
  stopLoop = startFrameLoop(video, onVideoFrame, (e) => {
    if (frameErrorShown) return; // the first one is enough; the console has the rest
    frameErrorShown = true;
    setMessage(`Frame processing failed: ${e instanceof Error ? e.message : String(e)}`);
  });
  updateButtons();
}

let busy = false;
async function withBusy(fn: () => Promise<void>): Promise<void> {
  if (busy) return;
  busy = true;
  updateButtons();
  try {
    await fn();
  } finally {
    busy = false;
    updateButtons();
  }
}

btnCamera.addEventListener("click", () => {
  unlockSpeech(); // must run inside the tap handler (iOS)
  warmVoices();
  void withBusy(async () => {
    stopSource();
    setMessage("");
    holdWake(); // inside the tap; released by stopSource if the camera fails
    try {
      const cam = await openCamera(video);
      stream = cam.stream;
      watchTracks(cam.stream);
      source = "camera";
      facingMode = cam.settings.facingMode ?? "user";
      reportedFps = cam.settings.frameRate ?? null;
    } catch (e) {
      setMessage(cameraErrorMessage(e));
      return;
    }
    await startTracking();
  });
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  void withBusy(async () => {
    stopSource();
    setMessage("");
    holdWake();
    objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;
    source = "file";
    facingMode = null;
    reportedFps = null;
    try {
      await video.play();
    } catch (e) {
      const msg = `Could not play the video: ${e instanceof Error ? e.message : String(e)}`;
      stopSource();
      setMessage(msg);
      return;
    }
    await startTracking();
  });
});

// ---- controls ----
function updateButtons(): void {
  btnCamera.disabled = busy;
  fileInput.disabled = busy;
  btnRecord.disabled = busy || !landmarker || !stopLoop || step.active || guide !== null;
  btnCalibrate.disabled = btnRecord.disabled;
  btnStop.disabled = !step.active && !guide;
  selGuide.disabled = step.active || guide !== null;
  if (!guide) btnForce.hidden = true;
  btnExport.disabled = lastSession === null;
}

btnRecord.addEventListener("click", () => {
  unlockSpeech();
  warmVoices();
  if (!landmarker || step.active || guide) return;
  setMessage("");
  const hand = ghostHand();
  if (!hand) {
    startStep();
    return;
  }
  guide = new PositionGuide(hand, nowS());
  updateButtons();
  cueEl.scrollIntoView({ block: "start" }); // bring the instruction and the picture into view
});
btnCalibrate.addEventListener("click", () => {
  unlockSpeech();
  warmVoices();
  if (!landmarker || step.active || guide) return;
  setMessage("");
  photoTest = true;
  startStep(30);
});
btnForce.addEventListener("click", () => {
  if (guide) startStep();
});
btnStop.addEventListener("click", () => {
  if (!cancelGuide()) step.stop("stopped_early");
});
selGuide.addEventListener("change", () => {
  updateButtons();
  draw();
});
btnExport.addEventListener("click", () => {
  if (lastSession) downloadSession(lastSession);
});
selView.addEventListener("change", draw);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    cancelGuide();
    step.stop("hidden");
  } else requestWake();
});

// ---- live status, every 500 ms ----
function sampleLuma(): void {
  if (!lumaCtx || !stopLoop || video.readyState < 2 || !video.videoWidth) return;
  try {
    lumaCtx.drawImage(video, 0, 0, 64, 36);
    luma = meanLuma(lumaCtx.getImageData(0, 0, 64, 36).data);
  } catch {
    luma = null;
  }
}

setInterval(() => {
  sampleLuma();
  if (guide?.canForce(nowS())) btnForce.hidden = false;
  statusEl.textContent = formatStatus({
    source: stopLoop ? `${source}${facingMode ? ` (facing ${facingMode})` : ""}` : "none",
    videoW: dims?.w ?? video.videoWidth,
    videoH: dims?.h ?? video.videoHeight,
    delegate: landmarker ? landmarker.delegate + (landmarker.gpuError ? ` (GPU failed: ${landmarker.gpuError})` : "") : "-",
    clock: clock.source,
    fellBack: clock.fellBack,
    reportedFps,
    cameraFps: cameraFps().fps,
    cameraFromCallbacks: cameraFps().fromCallbacks,
    inferenceFps: inferMeter.rate(nowS()),
    frameAgeS: stopLoop ? (lastVideoFrameS === null ? Infinity : nowS() - lastVideoFrameS) : null,
    luma,
    left: quality.assess("left", luma, nowS()),
    right: quality.assess("right", luma, nowS()),
    step: step.statusText(),
  });
}, 500);

warmVoices();
updateButtons();
