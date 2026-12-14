// Capture lab: wires the camera session, quality, ghost hand, cues, recording and analysis.
import type { SessionAnalysis } from "../capture/analyzeSession";
import { cameraErrorMessage } from "../capture/camera";
import { CameraSession, type CameraError } from "../capture/cameraSession";
import type { Lang } from "../capture/cues";
import { HandWatch } from "../capture/follow";
import { GUIDE_TEXT, PositionGuide } from "../capture/ghost";
import { drawGhost } from "../capture/ghostDraw";
import { labelFrame } from "../capture/hands";
import { drawOverlay } from "../capture/overlay";
import { meanLuma } from "../capture/quality";
import { keepForExport, type Session, type SessionMeta } from "../capture/session";
import { speak, unlockSpeech } from "../capture/speech";
import type { HandLabel, RawHand, RecordedFrame } from "../capture/types";
import { ALGORITHM_VERSION } from "../dsp/types";
import { downloadSession, renderResults } from "./results";
import { formatStatus, HandQualityBuffers } from "./status";
import { END_TEXT, StepRunner } from "../capture/step";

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

// ---- state ----
let recordedDims: { w: number; h: number } | null = null; // size of the step's first recorded frame
let luma: number | null = null;
let lastHands: RawHand[] = [];
const quality = new HandQualityBuffers();
let lastSession: Session | null = null;
let guide: PositionGuide | null = null; // waiting for the hand to reach the ghost, before the countdown
let ghostMatched = false;
let watch: HandWatch | null = null; // while recording with the ghost hand
let handLost = false;

const lang = () => selLang.value as Lang;
const ghostHand = (): HandLabel | null => (selGuide.value === "off" ? null : (selGuide.value as HandLabel));
const viewMode = () => selView.value as SessionMeta["viewMode"];
let message = "";
let cameraNotice = ""; // while the camera is lost; kept apart so its return doesn't clear the message
function showText(): void {
  messageEl.textContent = [cameraNotice, message].filter(Boolean).join(" ");
}
function setMessage(text: string): void {
  message = text;
  showText();
}
function setCameraNotice(text: string): void {
  cameraNotice = text;
  showText();
}

const nowS = () => performance.now() / 1000;

// ---- camera ----
const camera = new CameraSession(video, {
  onFrame: handleFrame,
  onResize: handleResize,
  onStop() {
    cancelGuide();
    step.stop("stopped_early");
    quality.clear();
    lastHands = [];
    setCameraNotice("");
  },
  onLost(reason) {
    cancelGuide();
    step.stop("stalled"); // its end hook says what happened to the recording
    setCameraNotice(reason === "interrupted" ? "The camera was interrupted." : "The camera stopped.");
  },
  onRestored: () => setCameraNotice(""),
  onError: (e) => setMessage(errorText(e)),
  onChange: updateButtons,
});

function errorText({ kind, error }: CameraError): string {
  if (kind === "camera") return cameraErrorMessage(error);
  const why = error instanceof Error ? error.message : error instanceof Event ? `a file failed to load (${error.type})` : String(error);
  const what = { file: "Could not play the video", model: "Could not load the hand model", frame: "Frame processing failed" };
  return `${what[kind]}: ${why}`;
}

function handleFrame(f: RecordedFrame): void {
  const dims = camera.dims;
  if (step.recording && !recordedDims && dims) recordedDims = { ...dims }; // a later change aborts "resized"
  step.onFrame(f);
  const live = labelFrame(f, camera.inputMirrored);
  if (!live) return;
  lastHands = live.hands;
  if (dims) quality.push(live, dims.w / dims.h, nowS());
  guideFrame(f, live.hands);
  draw();
}

// ---- ghost hand guide ----
function guideFrame(f: RecordedFrame, hands: RawHand[]): void {
  const dims = camera.dims;
  if (!dims) return;
  if (guide) {
    const s = guide.update(hands, dims.w / dims.h, nowS());
    ghostMatched = s.matched;
    cueEl.textContent = GUIDE_TEXT[lang()][s.hint](guide.hand);
    if (s.ready) startStep();
  } else if (step.recording && watch) {
    const lost = watch.update(f, dims.w / dims.h);
    if (lost !== handLost) cueEl.textContent = lost ? GUIDE_TEXT[lang()].lost(ghostHand()!) : "";
    handLost = lost;
  }
}

function startStep(): void {
  guide = null;
  handLost = false;
  step.start(Number(selDuration.value), lang());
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
  quality.clear();
}

function draw(): void {
  const dims = camera.dims;
  if (dims && (canvas.width !== dims.w || canvas.height !== dims.h)) {
    canvas.width = dims.w;
    canvas.height = dims.h;
  }
  const hand = ghostHand();
  if (hand && step.recording) {
    drawOverlay(ctx, [], "mirror", null); // measuring: the live picture and the still ghost, without the skeleton
    drawGhost(ctx, hand, true);
    return;
  }
  drawOverlay(ctx, lastHands, viewMode(), step.countdown);
  if (hand && camera.running) drawGhost(ctx, hand, ghostMatched || step.active);
}

// ---- recording step ----
const round1 = (v: number) => Math.round(v * 10) / 10;
const step = new StepRunner({
  cue(text, lang) {
    cueEl.textContent = text;
    speak(text, lang); // false only means "no voice this time"; the text is always shown
  },
  begin() {
    camera.resetTracking();
    quality.clear();
    recordedDims = null;
    const hand = ghostHand();
    watch = hand && new HandWatch(hand, camera.inputMirrored);
  },
  meta: (durationS) => ({
    format: "seismo-landmarks",
    formatVersion: 2,
    algorithmVersion: ALGORITHM_VERSION,
    createdAt: new Date().toISOString(),
    source: camera.source,
    facingMode: camera.facingMode,
    imageWidth: camera.dims?.w ?? video.videoWidth,
    imageHeight: camera.dims?.h ?? video.videoHeight,
    reportedFps: camera.reportedFps,
    measuredCameraFps: null,
    inferenceFps: null,
    delegate: camera.delegate ?? "CPU",
    clock: "mediaTime",
    clockFellBack: false,
    inputMirrored: camera.inputMirrored,
    viewMode: ghostHand() ? "mirror" : viewMode(), // with the ghost, the live picture stays on
    guide: ghostHand() ?? undefined,
    userAgent: navigator.userAgent,
    aborted: null,
    plannedDurationS: durationS,
  }),
  endPatch: () => ({
    ...(recordedDims ? { imageWidth: recordedDims.w, imageHeight: recordedDims.h } : {}),
    measuredCameraFps: round1(camera.cameraFps().fps),
    inferenceFps: round1(camera.inferenceFps()),
    clock: camera.clock.source,
    clockFellBack: camera.clock.fellBack,
  }),
  end(session, reason) {
    ghostMatched = false;
    updateButtons();
    if (reason !== null) cueEl.textContent = "";
    if (!session) {
      setMessage(END_TEXT.cancelled);
      return;
    }
    lastSession = keepForExport(lastSession, session);
    if (session.meta.aborted !== null) {
      const kept = lastSession === session ? "" : " Export still saves your last recording that was long enough to measure.";
      setMessage(END_TEXT[session.meta.aborted] + kept);
    }
    updateButtons();
    analyse(session);
  },
});

// ---- analysis worker ----
const worker = new Worker(new URL("../capture/analysis.worker.ts", import.meta.url), { type: "module" });
const pending: Session["meta"][] = []; // the worker answers in order
worker.onmessage = (e: MessageEvent<{ result?: SessionAnalysis; error?: string }>) => {
  const meta = pending.shift();
  if (e.data.error !== undefined) resultsEl.textContent = `Analysis failed: ${e.data.error}`;
  else if (e.data.result && meta) renderResults(resultsEl, e.data.result, meta);
};
worker.onerror = (e) => {
  pending.length = 0;
  resultsEl.textContent = `Analysis worker failed: ${e.message}`;
};

function analyse(session: Session): void {
  pending.push(session.meta);
  resultsEl.textContent = "Analysing…";
  worker.postMessage({ session });
}

// ---- sources ----
function warmVoices(): void {
  try {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
  } catch {
    // speech is optional
  }
}

/** Runs in the tap, with no await before the camera is asked for: iOS needs that for speech, wake lock and camera. */
function startSource(start: () => Promise<void>): void {
  if (camera.busy) return;
  camera.stop(); // first, so that the message of a recording it ends is cleared too
  setMessage("");
  void start();
}

btnCamera.addEventListener("click", () => {
  unlockSpeech(); // must run inside the tap handler (iOS)
  warmVoices();
  startSource(() => camera.start());
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (file) startSource(() => camera.startFile(file));
});

// ---- controls ----
function updateButtons(): void {
  btnCamera.disabled = camera.busy;
  fileInput.disabled = camera.busy;
  btnRecord.disabled = !camera.ready || step.active || guide !== null;
  btnStop.disabled = !step.active && !guide;
  selGuide.disabled = step.active || guide !== null;
  if (!guide) btnForce.hidden = true;
  btnExport.disabled = lastSession === null;
}

btnRecord.addEventListener("click", () => {
  unlockSpeech();
  warmVoices();
  if (!camera.ready || step.active || guide) return;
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
  }
});

// ---- live status, every 500 ms ----
function sampleLuma(): void {
  if (!lumaCtx || !camera.running || video.readyState < 2 || !video.videoWidth) return;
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
    source: camera.running ? `${camera.source}${camera.facingMode ? ` (facing ${camera.facingMode})` : ""}` : "none",
    videoW: camera.dims?.w ?? video.videoWidth,
    videoH: camera.dims?.h ?? video.videoHeight,
    delegate: camera.delegate ? camera.delegate + (camera.gpuError ? ` (GPU failed: ${camera.gpuError})` : "") : "-",
    clock: camera.clock.source,
    fellBack: camera.clock.fellBack,
    reportedFps: camera.reportedFps,
    cameraFps: camera.cameraFps().fps,
    cameraFromCallbacks: camera.cameraFps().fromCallbacks,
    inferenceFps: camera.inferenceFps(),
    frameAgeS: camera.frameAgeS,
    luma,
    left: quality.assess("left", luma, nowS()),
    right: quality.assess("right", luma, nowS()),
    step: step.statusText(),
  });
}, 500);

warmVoices();
updateButtons();
