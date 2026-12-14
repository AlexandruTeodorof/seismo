// The camera screen of a scan, upright or sideways (the layout is in seismo.css, .sm-scan). Built once; update()
// shows the controller's view, so the live picture and the ghost stay put while the words change.
import { GUIDE_TEXT } from "../capture/ghost";
import { placements, POSES, type PlannedStep } from "../capture/poses";
import { button, countdown, dots, iconButton, overlay, recordButton } from "../ui/components";
import { h } from "../ui/dom";
import type { RawHand } from "../capture/types";
import { ghostHand, placeGhost, poseTile } from "../ui/ghostHand";
import { handLines } from "../ui/handLines";
import type { Key, Translator } from "../ui/i18n";
import { icon, type IconName } from "../ui/icons";
import type { ScanView } from "./scanController";
import { clock, poseHow, poseName, whyNotMeasured } from "./text";

export interface ScanHandlers {
  record(): void;
  cancel(): void;
  stopAndRedo(): void;
  force(): void;
  skip(): void;
  togglePhoneMoved(): void;
  redo(index: number): void;
  close(): void;
  cameraOn(): void;
}

/** The camera's state, as the screen shows it. */
export interface CameraState {
  ready: boolean; // tracking, with a picture
  dims: { w: number; h: number } | null;
  message: string | null; // starting, a problem, or interrupted
  canTurnOn: boolean; // the camera must be started again by a tap
}

const POSE_ICON: Record<PlannedStep["pose"], IconName> = {
  fingers_up: "pose-fingers-up",
  arm_out: "pose-arm-out",
  rest: "pose-rest",
  pointing: "pose-fingers-pointing",
};

export function scanScreen(tr: Translator, on: ScanHandlers) {
  const t = tr.t.bind(tr);
  const video = h("video", { playsinline: true, muted: true, autoplay: true });
  const stage = h("div", { class: "sm-scan-stage" });
  const lines = handLines(); // the tracking lines, over the ghost while the hand is lined up; hidden while recording

  // top bar
  const poseBadge = h("span", { class: "sm-badge on-camera" });
  const handBadge = h("span", { class: "sm-badge on-camera" });
  const progress = dots(7, 0);
  const progressBox = h("span", { class: "sm-overlay", style: "padding:9px 12px;border-radius:14px;display:inline-flex" }, progress.el);
  const top = h(
    "div",
    { class: "sm-scan-top" },
    h("div", null, iconButton({ icon: "close", label: t("closeScan"), onClick: () => on.close() }), poseBadge),
    h("div", null, handBadge, progressBox),
  );

  // instructions
  const tileBox = h("div", { style: "display:contents" });
  const howText = h("p", { class: "sm-small", style: "color:#DDE4E6" });
  const poseCard = overlay(h("div", { style: "display:flex;gap:12px;align-items:center" }, tileBox, howText));
  poseCard.classList.add("sm-scan-pose");
  const heading = h("p", { class: "sm-heading", "aria-live": "polite" });
  const sub = h("p", { class: "sm-small" });
  const extra = h("div", { class: "sm-stack", style: "margin-top:4px" });
  const msgCard = overlay(h("div", { class: "sm-stack", style: "gap:4px" }, heading, sub, extra));
  const ringBox = h("div", { style: "display:contents" });
  const recBadge = h("span", { class: "sm-badge on-camera" });
  const mHeading = h("p", { class: "sm-heading", "aria-live": "polite" });
  const mSub = h("p", { class: "sm-small" });
  const measureCard = overlay(h("div", { class: "sm-stack", style: "gap:12px" }, h("div", { style: "display:flex;gap:16px;align-items:center" }, ringBox, recBadge), mHeading, mSub));
  const instr = h("div", { class: "sm-scan-instr" }, poseCard, msgCard, measureCard);

  // record button
  const rec = recordButton("ready", t("recStartAria"), () => {
    const phase = last?.phase;
    if (phase === "ready") on.record();
    else if (phase === "waiting" || phase === "countdown") on.cancel();
    else if (phase === "recording") on.stopAndRedo();
  });
  const recCaption = h("span", { class: "sm-label" });
  const recBox = h("div", { class: "sm-scan-rec" }, rec.el, recCaption);

  // under it
  const moved = button({ label: t("movedPhone"), icon: "camera", size: "small", onCamera: true, onClick: () => on.togglePhoneMoved() });
  const skip = button({ label: t("skip"), icon: "arrow", size: "small", onCamera: true, onClick: () => on.skip() });
  const force = button({ label: t("startAnyway"), size: "small", onCamera: true, onClick: () => on.force() });
  const foot = h("div", { class: "sm-scan-foot" }, force, moved, skip);

  const el = h("div", { class: "sm-scan" }, video, stage, lines.el, top, instr, recBox, foot);

  // ---- the ghost over the picture ----
  let ghosts: { setMatched(m: boolean): void }[] = [];
  let ghostKey = "";
  let stepKey = "";
  let ring: ReturnType<typeof countdown> | null = null;
  let last: ScanView | null = null;
  let cam: CameraState = { ready: false, dims: null, message: t("camStarting"), canTurnOn: false };

  /** Where the picture is on the screen (object-fit: contain). */
  function layoutStage(step: PlannedStep, matched: boolean): void {
    const d = cam.dims;
    const cw = el.clientWidth, ch = el.clientHeight;
    const key = d ? `${step.pose}:${step.hand}:${d.w}x${d.h}:${cw}x${ch}` : "";
    if (key !== ghostKey) {
      ghostKey = key;
      stage.replaceChildren();
      ghosts = [];
      if (d && cw && ch) {
        const k = Math.min(cw / d.w, ch / d.h);
        const w = d.w * k, hh = d.h * k;
        const box = { left: `${(cw - w) / 2}px`, top: `${(ch - hh) / 2}px`, width: `${w}px`, height: `${hh}px` };
        Object.assign(stage.style, box);
        Object.assign(lines.el.style, box);
        for (const p of placements(step, d.w, d.h)) {
          const g = ghostHand(p.hand);
          placeGhost(g.el, p, w, hh);
          stage.append(g.el);
          ghosts.push(g);
        }
      }
    }
    for (const g of ghosts) g.setMatched(matched);
  }

  function showStep(v: ScanView): void {
    const key = `${v.index}:${v.steps.length}`;
    if (key === stepKey) return;
    stepKey = key;
    const { pose, hand } = v.step;
    poseBadge.replaceChildren(icon(POSE_ICON[pose], 13), t("poseOf", { n: POSES.indexOf(pose) + 1, name: poseName(tr, pose) }));
    handBadge.replaceChildren(h("i"), hand === "both" ? t("bothHands") : t(hand === "right" ? "rightHand" : "leftHand"));
    handBadge.style.color = hand === "both" ? "var(--sm-white)" : `var(--sm-${hand})`;
    tileBox.replaceChildren(poseTile(v.step));
    howText.textContent = poseHow(tr, pose);
    ring = countdown(v.durationS, hand === "left" ? "left" : "right");
    ringBox.replaceChildren(ring.el);
    progress.el.replaceWith((progress.el = dots(v.steps.length, v.index).el));
  }

  const showIf = (node: HTMLElement, visible: boolean) => (node.hidden = !visible);

  function update(v: ScanView): void {
    last = v;
    el.dataset.phase = v.phase;
    showStep(v);
    layoutStage(v.step, v.matched);
    const both = v.step.hand === "both";
    const recording = v.phase === "recording";
    syncLines();

    showIf(poseCard, v.phase === "ready" || v.phase === "waiting");
    showIf(measureCard, recording);
    showIf(msgCard, !recording || cam.message !== null);
    extra.replaceChildren();
    sub.textContent = "";

    if (cam.message !== null) {
      heading.textContent = cam.message;
      if (cam.canTurnOn) extra.append(button({ label: t("camOn"), icon: "camera", size: "small", onClick: () => on.cameraOn() }));
    } else if (v.phase === "ready") {
      heading.textContent = v.interruption ? t(`int_${v.interruption}` as Key) : t(both ? "readyTitleBoth" : "readyTitle");
      sub.textContent = t("readySub");
      const prev = v.lastTry !== null && v.lastTry !== v.index ? v.outcomes[v.lastTry] : undefined;
      if (prev?.kind === "saved" && prev.hands) {
        const why = Object.values(prev.hands).map((o) => whyNotMeasured(tr, o.result)).find((w) => w !== null);
        if (why) {
          extra.append(
            h("div", { class: "sm-scan-note" },
              icon("flag", 16),
              h("p", { class: "sm-small" }, t("prevNotMeasured", { why })),
              button({ label: t("redoIt"), size: "small", onCamera: true, onClick: () => on.redo(v.lastTry!) })),
          );
        }
      }
    } else if (v.phase === "waiting") {
      heading.textContent = v.hint ? GUIDE_TEXT[tr.lang][v.hint.hint](v.hint.hand) : GUIDE_TEXT[tr.lang].align(v.step.hand === "left" ? "left" : "right");
      sub.textContent = t("waitingSub");
    } else if (v.phase === "countdown") {
      heading.textContent = v.countdown ?? "";
      sub.textContent = t("countdownSub");
    }

    if (recording) {
      const elapsed = v.elapsedS ?? 0;
      ring?.set(v.durationS - elapsed);
      recBadge.replaceChildren(h("i"), t("rec", { t: clock(elapsed) }));
      recBadge.style.color = both ? "var(--sm-white)" : `var(--sm-${v.step.hand})`;
      mHeading.textContent = v.hint ? GUIDE_TEXT[tr.lang].lost(v.hint.hand) : t(both ? "measuringTitleBoth" : "measuringTitle");
      mSub.textContent = t("measuringSub", { n: v.index + 1, total: v.steps.length });
    }

    // record button
    const state = recording ? "on" : v.phase === "ready" ? "ready" : "armed";
    rec.set(state, t(recording ? "recStopAria" : v.phase === "ready" ? "recStartAria" : "recCancelAria"));
    recCaption.textContent = t(recording ? "recStop" : v.phase === "ready" ? "recStart" : "recWaiting");
    (rec.el as HTMLButtonElement).disabled = v.phase === "ready" && !cam.ready;
    showIf(recBox, v.phase !== "done");

    showIf(force, v.canForce);
    showIf(moved, !recording);
    moved.classList.toggle("is-on", v.phoneMoved);
    moved.setAttribute("aria-pressed", String(v.phoneMoved));
    showIf(skip, v.phase === "ready" || v.phase === "waiting");
  }

  /** The lines show only while the hand is lined up, with a live picture: never while recording or without a camera. */
  const linesOn = (): boolean =>
    cam.ready && cam.message === null && cam.dims !== null && last !== null && ["ready", "waiting", "countdown"].includes(last.phase);
  function syncLines(): void {
    if (linesOn()) return;
    lines.clear();
    lines.el.hidden = true;
  }

  // the cards start just below the top bar, which wraps onto two rows on a narrow screen
  const ro = new ResizeObserver(() => {
    el.style.setProperty("--sm-scan-top-h", `${top.offsetHeight}px`);
    if (last) update(last);
  });
  ro.observe(el);
  ro.observe(top);

  return {
    el,
    video,
    update,
    /** The hands found in the latest picture (unmirrored image coordinates); drawn unless recording. */
    hands(hands: RawHand[]): void {
      if (!linesOn()) return syncLines();
      lines.el.hidden = false;
      lines.draw(hands, cam.dims!.w, cam.dims!.h);
    },
    camera(state: CameraState): void {
      cam = state;
      if (last) update(last);
      else syncLines();
    },
    /** Shows the camera's state before the scan has started (no view yet). */
    starting(step: PlannedStep, total: number, durationS: number): void {
      update({
        phase: "ready", index: 0, steps: Array.from({ length: total }, () => step), step, hint: null, matched: false, canForce: false,
        countdown: null, elapsedS: null, durationS, phoneMoved: false, outcomes: [], interruption: null, lastTry: null,
      });
    },
    destroy(): void {
      ro.disconnect();
    },
  };
}

export type ScanScreen = ReturnType<typeof scanScreen>;
