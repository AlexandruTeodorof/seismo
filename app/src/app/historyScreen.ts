// The history: backup, then every scan and milestone, newest first.
import type { Pose } from "../capture/poses";
import type { HandLabel } from "../capture/types";
import { backupDue } from "../store/steps";
import type { History, Milestone } from "../store/types";
import { button, card, mark, scanCard, timelineRow, type PoseCell } from "../ui/components";
import { h } from "../ui/dom";
import type { Key, Translator } from "../ui/i18n";
import { icon, type IconName } from "../ui/icons";
import { wordmark } from "../ui/wordmark";
import { daysSince, timeline, type Mark, type PoseMarks } from "./historyModel";
import { dayLabel, poseName, scanWhen } from "./text";

export const POSE_ICON: Record<Pose, IconName> = {
  fingers_up: "pose-fingers-up",
  arm_out: "pose-arm-out",
  rest: "pose-rest",
  pointing: "pose-fingers-pointing",
};

/** The mark for one hand: filled, hollow (different framing), amber (not measured), grey (skipped, not analysed). */
export function markEl(hand: HandLabel, m: Mark): HTMLElement | null {
  switch (m) {
    case "measured":
      return mark(hand);
    case "framing":
      return mark(hand, "hollow");
    case "problem":
      return mark("flag");
    case "pending":
    case "skipped":
      return mark("mute");
    case "none":
      return null;
  }
}

function poseCell(tr: Translator, p: PoseMarks): PoseCell {
  const word = (hand: HandLabel) => tr.t(`mark_${p.hands.find((x) => x.hand === hand)!.mark}` as Key);
  return {
    icon: POSE_ICON[p.pose],
    label: tr.t("poseCell", { pose: poseName(tr, p.pose), r: word("right"), l: word("left") }),
    marks: p.hands.flatMap((x) => markEl(x.hand, x.mark) ?? []),
  };
}

export interface HistoryHandlers {
  back(): void;
  newScan(): void;
  openScan(id: string): void;
  milestone(m: Milestone | null): void; // null: a new one
  backup(): Promise<BackupOutcome>;
  graphs(): void;
  restore(file: File): Promise<string>; // the message to show
}

/** tap_again: the file is ready, but the phone wants a fresh tap before it opens the share sheet. */
export type BackupOutcome = "saved" | "cancelled" | "failed" | "tap_again";

export function backupCard(tr: Translator, lastBackupAt: string | null, scanCount: number, save: () => Promise<BackupOutcome>, now = new Date()): HTMLElement {
  const t = tr.t.bind(tr);
  const days = daysSince(lastBackupAt, now);
  const title = h("p", { style: "font-weight:600" }, days === null ? t("backupNever") : days === 0 ? t("backupToday") : days === 1 ? t("backupOneDay") : t("backupDays", { n: days }));
  const due = backupDue(lastBackupAt, scanCount, now);
  const restText = !due ? t("backupSub") : days === null ? t("backupFirstSub") : t("backupDueSub");
  const sub = h("p", { class: "sm-small", "aria-live": "polite" }, restText);
  const btn = button({ label: t("backupSave"), variant: due ? "primary" : "secondary", size: "small", disabled: scanCount === 0 }) as HTMLButtonElement;
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    sub.textContent = t("backupPreparing");
    const outcome = await save();
    btn.disabled = false;
    btn.lastChild!.textContent = outcome === "tap_again" ? t("backupShare") : t("backupSave");
    sub.textContent = { saved: t("backupDone"), cancelled: restText, failed: t("backupFailed"), tap_again: t("backupReady") }[outcome];
    if (outcome === "saved") title.textContent = t("backupToday");
  });
  return card(
    h("div", { style: "display:flex;align-items:center;gap:12px" },
      h("span", { class: "is-right", style: "display:inline-flex" }, icon("backup")),
      h("div", { style: "flex:1;display:flex;flex-direction:column;gap:2px" }, title, sub),
      btn),
  );
}

/** Picks a backup file and restores it; the outcome shows under the button. */
function restoreButton(tr: Translator, restore: HistoryHandlers["restore"]): HTMLElement {
  const input = h("input", { type: "file", accept: ".json,application/json", hidden: true });
  const status = h("p", { class: "sm-small", role: "status", style: "flex-basis:100%" });
  const btn = button({ label: tr.t("restore"), icon: "backup", variant: "ghost", size: "small", onClick: () => input.click() }) as HTMLButtonElement;
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file) return;
    btn.disabled = true;
    status.textContent = tr.t("restoreWorking");
    status.textContent = await restore(file);
    btn.disabled = false;
    input.value = "";
  });
  return h("div", { style: "display:contents" }, btn, input, status);
}

export function historyScreen(tr: Translator, history: History, lastBackupAt: string | null, notice: string | undefined, on: HistoryHandlers): HTMLElement {
  const t = tr.t.bind(tr);
  const legendItem = (m: HTMLElement, text: string) => h("p", { class: "sm-small", style: "display:flex;align-items:center;gap:6px" }, m, text);
  const items = timeline(history);
  const list = h(
    "div",
    { class: "sm-list" },
    ...items.map((x) => {
      switch (x.kind) {
        case "scan":
          return scanCard({
            date: scanWhen(tr, x.scan.startedAt, x.scan.utcOffsetMin),
            ratingLabel: t("yourRating"),
            rating: x.scan.rating,
            note: x.scan.comment || undefined,
            poses: x.poses.map((p) => poseCell(tr, p)),
            onClick: () => on.openScan(x.scan.id),
          });
        case "milestone": {
          const m = x.milestone;
          const sub = [m.name, m.dose, m.note].filter(Boolean).join(" · ");
          return timelineRow({ icon: "flag", date: dayLabel(tr, m.date), title: t(`ms_${m.type}` as Key), sub: sub || undefined, onClick: () => on.milestone(m) });
        }
      }
    }),
  );
  return h(
    "div",
    { class: "sm-page" },
    h("header", { class: "sm-header" }, wordmark(), button({ label: t("back"), variant: "ghost", size: "small", onClick: on.back })),
    h("div", { style: "display:flex;justify-content:space-between;align-items:center;gap:12px" },
      h("h1", { class: "sm-title" }, t("history")),
      button({ label: t("newScan"), icon: "scan", size: "small", onClick: on.newScan })),
    notice ? card(h("p", { class: "sm-small", role: "status" }, notice)) : null,
    backupCard(tr, lastBackupAt, history.scans.length, on.backup),
    h("div", { style: "display:flex;flex-wrap:wrap;gap:8px" },
      button({ label: t("graphs"), icon: "trend", variant: "secondary", size: "small", onClick: on.graphs }),
      button({ label: t("addMilestone"), icon: "flag", variant: "secondary", size: "small", onClick: () => on.milestone(null) }),
      restoreButton(tr, on.restore)),
    history.scans.length === 0
      ? h("p", { class: "sm-small" }, t("historyEmpty"))
      : h("div", { style: "display:flex;flex-wrap:wrap;gap:8px 14px" },
          legendItem(mark("right"), t("legendRight")),
          legendItem(mark("left"), t("legendLeft")),
          legendItem(mark("right", "hollow"), t("legendFraming")),
          legendItem(mark("flag"), t("legendProblem")),
          legendItem(mark("mute"), t("legendMute"))),
    list,
    h("p", { class: "sm-small", style: "margin-top:auto" }, t("notMedical")),
  );
}
