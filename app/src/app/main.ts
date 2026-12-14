// The Seismo app: home, the rating, the scan (camera) and its end. History (Stage C) comes next.
import "../ui/seismo.css";
import type { SessionAnalysis } from "../capture/analyzeSession";
import { CameraSession } from "../capture/cameraSession";
import { labelFrame } from "../capture/hands";
import { planSteps } from "../capture/poses";
import type { Session } from "../capture/session";
import { speak, unlockSpeech } from "../capture/speech";
import { ALGORITHM_VERSION } from "../dsp/types";
import { differentFraming, seriesAt } from "../store/marks";
import { askToKeepData, Store } from "../store/store";
import { button, sheet } from "../ui/components";
import { h } from "../ui/dom";
import { pageTranslator } from "../ui/i18n";
import { langSwitch } from "../ui/langSwitch";
import { wordmark } from "../ui/wordmark";
import { doneScreen, type DoneRow } from "./doneScreen";
import { ratingScreen, type ScanChoice } from "./rating";
import { ScanController } from "./scanController";
import { scanScreen, type CameraState, type ScanScreen } from "./scanScreen";
import { cameraErrorText } from "./text";

const tr = pageTranslator();
const t = tr.t.bind(tr);
const root = document.getElementById("app")!;
const store = new Store();
// store.discardAbandoned() waits for Stage C, which makes it safe with the app open in two tabs.

// ---- analysis, off the main thread ----
// The worker answers in order. After an error or a timeout it is replaced, and what it still owed fails:
// those recordings are saved and analysed again later (stepsToAnalyse).
const ANALYSIS_TIMEOUT_MS = 60_000;
type Job = { resolve(a: SessionAnalysis): void; reject(e: unknown): void; timer: ReturnType<typeof setTimeout> };
let worker: Worker | null = null;
let jobs: Job[] = [];

function failWorker(why: string): void {
  worker?.terminate();
  worker = null;
  for (const j of jobs.splice(0)) {
    clearTimeout(j.timer);
    j.reject(new Error(why));
  }
}

function analysisWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("../capture/analysis.worker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<{ result?: SessionAnalysis; error?: string }>) => {
    const j = jobs.shift();
    if (!j) return;
    clearTimeout(j.timer);
    if (e.data.result) j.resolve(e.data.result);
    else j.reject(new Error(e.data.error ?? "analysis failed"));
  };
  w.onerror = (e) => failWorker(e.message || "analysis worker failed");
  return (worker = w);
}

const analyse = (session: Session) =>
  new Promise<SessionAnalysis>((resolve, reject) => {
    const w = analysisWorker();
    jobs.push({ resolve, reject, timer: setTimeout(() => failWorker("analysis timed out"), ANALYSIS_TIMEOUT_MS) });
    w.postMessage({ session });
  });

function warmVoices(): void {
  try {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
  } catch {
    // speech is optional
  }
}

// ---- screens ----
function page(...children: HTMLElement[]): void {
  root.className = "";
  root.replaceChildren(...children);
}

function showHome(): void {
  page(
    h("div", { class: "sm-page" },
      h("header", { class: "sm-header" }, wordmark(), langSwitch(tr)),
      h("div", { class: "sm-stack" }, h("h1", { class: "sm-title" }, t("appTagline"))),
      button({ label: t("startScan"), icon: "scan", block: true, onClick: showRating }),
      button({ label: t("openLab"), icon: "camera", variant: "secondary", block: true, href: "/lab" }),
      button({ label: t("openDesignSystem"), variant: "ghost", href: "/design-system" }),
      h("p", { class: "sm-small", style: "margin-top:auto" }, t("notMedical"))),
  );
  onLang = showHome;
}

function showRating(): void {
  page(ratingScreen(tr, { onBack: showHome, onStart: startScan }));
  onLang = showRating;
}

// ---- the scan ----
let ctrl: ScanController | null = null;
let camera: CameraSession | null = null;
let screen: ScanScreen | null = null;
let camState: CameraState = { ready: false, dims: null, message: null, canTurnOn: false };
let recordedDims: { w: number; h: number } | null = null;
let cameraStarting = false; // its message goes once the camera is ready
let onLang: () => void = showHome;

function setCamera(patch: Partial<CameraState>): void {
  if (cameraStarting && camera?.ready && camera.dims) {
    cameraStarting = false;
    patch = { message: null, ...patch };
  }
  camState = { ...camState, ...patch, ready: !!camera?.ready && !!camera.dims, dims: camera?.dims ?? null };
  screen?.camera(camState);
}

/** Opens the camera screen and the camera. Runs inside a tap, with no await before the camera is asked for (iOS). */
function openCamera(): void {
  unlockSpeech();
  warmVoices();
  screen?.destroy();
  screen = scanScreen(tr, {
    record: () => {
      unlockSpeech();
      const d = camera?.dims;
      if (camera?.ready && d) ctrl?.record(d.w, d.h);
    },
    cancel: () => ctrl?.cancel(),
    stopAndRedo: () => ctrl?.stopAndRedo(),
    force: () => ctrl?.force(),
    skip: () => ctrl?.skip(),
    togglePhoneMoved: () => ctrl?.togglePhoneMoved(),
    redo: (i) => ctrl?.redo(i),
    close: askToEnd,
    cameraOn: () => {
      cameraStarting = true;
      setCamera({ message: t("camStarting"), canTurnOn: false });
      void camera?.start();
    },
  });
  page(screen.el);
  onLang = () => {}; // the language is chosen on home; the scan keeps it
  camera = new CameraSession(screen.video, {
    onFrame: (f) => {
      const d = camera?.dims;
      if (d) ctrl?.onFrame(f, d.w, d.h);
      const live = labelFrame(f, camera!.inputMirrored); // null for a repeated picture: keep the last lines
      if (live) screen?.hands(live.hands);
      if (!camState.ready) setCamera({});
    },
    onResize: () => {
      ctrl?.interrupt("resized");
      setCamera({});
    },
    onStop: () => {},
    onLost: (reason) => {
      ctrl?.interrupt("stalled");
      setCamera({ message: t(reason === "interrupted" ? "camInterrupted" : "camStopped"), canTurnOn: reason === "stopped" });
    },
    onRestored: () => setCamera({ message: null, canTurnOn: false }),
    onError: (e) => {
      if (e.kind === "frame") {
        console.error("frame processing failed", e.error); // the camera goes on; later errors only reach the console
        return;
      }
      cameraStarting = false;
      setCamera({ message: cameraErrorText(tr, e), canTurnOn: true });
    },
    onChange: () => setCamera({}),
  });
  cameraStarting = true;
  setCamera({ message: t("camStarting"), canTurnOn: false });
  void camera.start();
}

let scanAttempt = 0; // a rating saved after its scan screen was left is not used

function startScan(choice: ScanChoice): void {
  ctrl = null;
  const attempt = ++scanAttempt;
  openCamera();
  const steps = planSteps(choice.pointing);
  screen!.starting(steps[0]!, steps.length, choice.durationS);
  void askToKeepData();
  store
    .startScan({ rating: choice.rating, comment: choice.comment, lastMedication: null, durationS: choice.durationS, pointing: choice.pointing })
    .then((scan) => {
      if (attempt !== scanAttempt || !screen || !root.contains(screen.el)) {
        void store.discardIfEmpty(scan.id).catch(() => {});
        return;
      }
      ctrl = new ScanController(scan.id, choice.durationS, choice.pointing, {
        store,
        analyse,
        cue: (text, lang) => speak(text, lang),
        lang: () => tr.lang,
        meta: (durationS) => ({
          format: "seismo-landmarks",
          formatVersion: 2,
          algorithmVersion: ALGORITHM_VERSION,
          createdAt: new Date().toISOString(),
          source: camera!.source,
          facingMode: camera!.facingMode,
          imageWidth: camera!.dims?.w ?? screen!.video.videoWidth,
          imageHeight: camera!.dims?.h ?? screen!.video.videoHeight,
          reportedFps: camera!.reportedFps,
          measuredCameraFps: null,
          inferenceFps: null,
          delegate: camera!.delegate ?? "CPU",
          clock: "mediaTime",
          clockFellBack: false,
          inputMirrored: camera!.inputMirrored,
          viewMode: "mirror",
          userAgent: navigator.userAgent,
          aborted: null,
          plannedDurationS: durationS,
        }),
        endPatch: () => ({
          ...(recordedDims ? { imageWidth: recordedDims.w, imageHeight: recordedDims.h } : {}),
          measuredCameraFps: Math.round(camera!.cameraFps().fps * 10) / 10,
          inferenceFps: Math.round(camera!.inferenceFps() * 10) / 10,
          clock: camera!.clock.source,
          clockFellBack: camera!.clock.fellBack,
        }),
        resetTracking: () => {
          camera?.resetTracking();
          recordedDims = camera?.dims ? { ...camera.dims } : null;
        },
        inputMirrored: false,
        nowS: () => performance.now() / 1000,
      }, onScanChange);
      onScanChange();
    })
    .catch(() => {
      camera?.stop();
      showRating(); // could not save the rating: nothing was recorded
    });
}

function onScanChange(): void {
  if (!ctrl) return;
  const v = ctrl.view();
  if (v.phase !== "done") {
    if (screen && root.contains(screen.el)) screen.update(v);
    return;
  }
  if (camera?.running) camera.stop();
  void showDone();
}

function askToEnd(): void {
  if (!ctrl) {
    scanAttempt++;
    camera?.stop();
    showRating();
    return;
  }
  document.body.append(
    sheet({
      title: t("endTitle"),
      body: t("endBody"),
      actions: [
        { label: t("endConfirm"), onClick: () => ctrl?.finish() },
        { label: t("keepGoing"), variant: "secondary" },
      ],
    }),
  );
}

let doneShown = 0;
async function showDone(): Promise<void> {
  const c = ctrl;
  if (!c) return;
  const call = ++doneShown;
  const v = c.view();
  const history = await store.history().catch(() => null);
  if (call !== doneShown || ctrl !== c) return; // a newer change is being shown
  const scan = history?.scans.find((s) => s.id === c.scanId);
  const series = history && scan ? seriesAt(history.series, scan.startedAt) : undefined;
  const results = new Map(history?.scans.flatMap((s) => s.steps).flatMap((s) => (s.result ? [[s.id, s.result] as const] : [])));
  const rows: DoneRow[] = v.steps.map((step, i) => {
    const o = v.outcomes[i];
    return { step, outcome: o, differentFraming: o?.kind === "saved" ? differentFraming(o.step, results.get(o.step.id), series, (id) => results.get(id)) : {} };
  });
  page(
    doneScreen(tr, rows, {
      redo: (i) => {
        openCamera();
        c.redo(i);
      },
      done: async () => {
        await c.settled();
        await store.discardIfEmpty(c.scanId).catch(() => {});
        ctrl = null;
        showHome();
      },
    }),
  );
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") ctrl?.interrupt("hidden");
});

tr.onChange(() => onLang());
showHome();
