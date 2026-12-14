// The Seismo app: home, the rating, the scan (camera) and its end, and the history.
import "../ui/seismo.css";
import type { SessionAnalysis } from "../capture/analyzeSession";
import { CameraSession } from "../capture/cameraSession";
import { labelFrame } from "../capture/hands";
import { planSteps } from "../capture/poses";
import type { Session } from "../capture/session";
import { speak, unlockSpeech } from "../capture/speech";
import { ALGORITHM_VERSION } from "../dsp/types";
import { differentFraming, recorded } from "../store/marks";
import { backupDue } from "../store/steps";
import { askToKeepData, Store } from "../store/store";
import type { Milestone } from "../store/types";
import { button, card, sheet } from "../ui/components";
import { icon } from "../ui/icons";
import { h } from "../ui/dom";
import { pageTranslator } from "../ui/i18n";
import { langSwitch } from "../ui/langSwitch";
import { wordmark } from "../ui/wordmark";
import { doneScreen, type DoneRow } from "./doneScreen";
import { milestoneScreen } from "./forms";
import { scanDetail } from "./historyModel";
import { historyScreen } from "./historyScreen";
import { scanDetailScreen } from "./scanDetailScreen";
import { holdScan, openScans } from "./scanLock";
import { ReadyFile, shareBackup, shareFile } from "./readyFile";
import type { ReportOptions } from "./report";
import { reportScreen } from "./reportScreen";
import { tidyUp } from "./tidyUp";
import { ratingScreen, type ScanChoice } from "./rating";
import { ScanController } from "./scanController";
import { scanScreen, type CameraState, type ScanScreen } from "./scanScreen";
import { cameraErrorText, today } from "./text";
import { DEFAULT_GRAPHS, graphsScreen, type GraphState } from "./graphsScreen";

const tr = pageTranslator();
const t = tr.t.bind(tr);
const root = document.getElementById("app")!;
const store = new Store();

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
let shown = 0; // counts screen changes: a screen still loading is not shown once another has been

let leave: (() => void) | null = null; // the shown screen's clean-up (charts), run when another is shown

function page(...children: HTMLElement[]): void {
  shown++;
  leave?.();
  leave = null;
  root.className = "";
  root.replaceChildren(...children);
}

function showHome(): void {
  const reminder = h("div", { style: "display:contents" });
  page(
    h("div", { class: "sm-page" },
      h("header", { class: "sm-header" }, wordmark(), langSwitch(tr)),
      h("div", { class: "sm-stack" }, h("h1", { class: "sm-title" }, t("appTagline"))),
      button({ label: t("startScan"), icon: "scan", block: true, onClick: showRating }),
      button({ label: t("history"), icon: "history", variant: "secondary", block: true, onClick: () => void showHistory() }),
      button({ label: t("graphs"), icon: "trend", variant: "secondary", block: true, onClick: () => void showGraphs() }),
      reminder,
      button({ label: t("openLab"), icon: "camera", variant: "ghost", block: true, href: "/lab" }),
      h("p", { class: "sm-small", style: "margin-top:auto" }, t("notMedical"))),
  );
  onLang = showHome;
  void Promise.all([store.lastBackupAt(), store.history()])
    .then(([last, history]) => {
      if (!backupDue(last, history.scans.length)) return;
      reminder.replaceChildren(
        card(h("div", { style: "display:flex;align-items:center;gap:12px" },
          h("span", { class: "is-right", style: "display:inline-flex" }, icon("backup")),
          h("p", { class: "sm-small", style: "flex:1" }, t(last === null ? "backupFirst" : "backupReminder")),
          button({ label: t("backupSave"), size: "small", variant: "secondary", onClick: () => void showHistory() }))),
      );
    })
    .catch(() => {});
}

// ---- history ----
async function showHistory(notice?: string): Promise<void> {
  const call = shown;
  const [history, last] = await Promise.all([store.history(), store.lastBackupAt()]);
  if (call !== shown) return; // the user went elsewhere meanwhile
  page(
    historyScreen(tr, history, last, notice, {
      back: showHome,
      newScan: showRating,
      openScan: (id) => void showScan(id),
      milestone: showMilestone,
      backup: saveBackup,
      graphs: () => void showGraphs(),
      restore: restoreFrom,
    }),
  );
  onLang = () => void showHistory();
}

/** Adds a backup's records, then shows the history with them and analyses any recording not analysed yet. */
async function restoreFrom(file: File): Promise<string> {
  const call = shown;
  const out = await store.restoreBackup(file);
  const { added } = out;
  const any = Object.values(added).some((n) => n > 0);
  const why = out.error ? (out.error instanceof Error ? out.error.message : String(out.error)) : "";
  if (out.error) console.error("restore failed", out.error);
  const msg = !out.error
    ? any ? t("restoreDone", { scans: added.scans, milestones: added.milestones }) : t("restoreNothing")
    : any ? t("restorePartly", { scans: added.scans, milestones: added.milestones, why }) : t("restoreFailed", { why });
  if (any) runTidyUp();
  if (any && call === shown) void showHistory(msg); // only if the user is still on the history
  return msg;
}

// ---- graphs ----
const graphState: GraphState = structuredClone(DEFAULT_GRAPHS); // kept while the app is open

async function showGraphs(): Promise<void> {
  const call = shown;
  const history = await store.history();
  if (call !== shown) return;
  const g = graphsScreen(tr, history, today(), graphState, { back: () => void showHistory(), report: () => void showReport() });
  page(g.el);
  leave = g.destroy;
  onLang = () => void showGraphs();
}

// ---- the neurologist's PDF ----
const readyReport = new ReadyFile();
let readyReportFor = ""; // the options the kept PDF was made with

/** pdf-lib and the PDF fonts load only when a report is made. */
async function buildReport(o: Omit<ReportOptions, "today" | "appVersion">): Promise<File> {
  const font = async (n: string) => new Uint8Array(await (await fetch(`/fonts/pdf/${n}.ttf`)).arrayBuffer());
  const [{ makeReport }, history, regular, bold, mono] = await Promise.all([
    import("./report"), store.history(), font("Inter-Regular"), font("Inter-Bold"), font("JetBrainsMono-Regular"),
  ]);
  const day = today();
  const bytes = await makeReport(history, { ...o, today: day, appVersion: import.meta.env.VITE_APP_VERSION ?? "dev" }, tr, { regular, bold, mono });
  return new File([bytes as Uint8Array<ArrayBuffer>], `seismo-report-${day}.pdf`, { type: "application/pdf" });
}

async function showReport(): Promise<void> {
  const call = shown;
  const history = await store.history();
  if (call !== shown) return;
  page(reportScreen(tr, history, { period: graphState.shown, part: graphState.part }, {
    back: () => void showGraphs(),
    make: (o) => {
      // a PDF kept for a second tap is only shared for the options it was made with
      const key = JSON.stringify(o);
      if (key !== readyReportFor) readyReport.take();
      readyReportFor = key;
      return shareFile(() => buildReport(o), readyReport, navigator, download);
    },
  }));
  onLang = () => void showReport();
}

async function showScan(id: string): Promise<void> {
  const call = shown;
  const d = scanDetail(id, await store.history());
  if (call !== shown) return;
  if (!d) return void showHistory();
  page(
    scanDetailScreen(tr, d, {
      back: () => void showHistory(),
      saveComment: (comment) => store.editComment(id, comment),
      deleteScan: () => void store.deleteScan(id).finally(() => void showHistory()),
    }),
  );
  onLang = () => void showScan(id);
}

function showMilestone(m: Milestone | null): void {
  page(
    milestoneScreen(tr, m, {
      back: () => void showHistory(),
      save: async (x) => {
        await store.putMilestone(x);
        await showHistory();
      },
      delete: (id) => void store.deleteMilestone(id).finally(() => void showHistory()),
    }),
  );
  onLang = () => showMilestone(m);
}

const readyBackup = new ReadyFile();
function download(file: File): void {
  const url = URL.createObjectURL(file);
  h("a", { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const saveBackup = () => shareBackup(store, readyBackup, navigator, download);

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

let releaseScan = () => {};

function startScan(choice: ScanChoice): void {
  ctrl = null;
  releaseScan();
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
      releaseScan = holdScan(scan.id); // another tab won't discard it while it is open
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
  const all = history ? recorded(history.scans) : [];
  const rows: DoneRow[] = v.steps.map((step, i) => {
    const o = v.outcomes[i];
    const result = o?.kind === "saved" ? all.find((r) => r.step.id === o.step.id)?.result : undefined;
    return { step, outcome: o, differentFraming: o?.kind === "saved" && scan ? differentFraming(o.step, result, scan.deviceId, all) : {} };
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
        releaseScan();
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
function runTidyUp(): void {
  void tidyUp({ store, analyse, openScans, scanning: () => ctrl !== null || (screen !== null && root.contains(screen.el)) });
}
runTidyUp();
