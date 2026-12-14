// After the scan: every step and what became of it, with redo. No numbers yet: those come with the history screen.
import { handsOf, type PlannedStep } from "../capture/poses";
import { serializeSession, type Session } from "../capture/session";
import type { HandLabel } from "../capture/types";
import { isMeasured } from "../store/marks";
import { badge, button, card, mark, stepRow } from "../ui/components";
import { h } from "../ui/dom";
import type { Translator } from "../ui/i18n";
import type { Outcome } from "./scanController";
import { poseName, whyNotMeasured } from "./text";

export interface DoneRow {
  step: PlannedStep;
  outcome: Outcome | undefined;
  differentFraming: Partial<Record<HandLabel, boolean | null>>; // see differentFraming in store/marks
}

function download(session: Session): void {
  const url = URL.createObjectURL(new Blob([serializeSession(session)], { type: "application/json" }));
  const a = h("a", { href: url, download: `seismo-recording-${session.meta.createdAt.replace(/[:.]/g, "-")}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function status(tr: Translator, o: Outcome | undefined): { badge: HTMLElement; why: string | null; problem: boolean } {
  const t = tr.t.bind(tr);
  const mute = (text: string) => ({ badge: badge({ text, tone: "mute" }), why: null, problem: false });
  const flag = (text: string, why: string | null = null) => ({ badge: badge({ text, tone: "flag", icon: "flag" }), why, problem: true });
  if (!o) return mute(t("st_not_recorded"));
  switch (o.kind) {
    case "skipped":
      return mute(t("st_skipped"));
    case "saving":
      return mute(t("st_saving"));
    case "not_saved":
      return flag(t("st_not_saved"));
    case "saved": {
      if (!o.complete) return flag(t("st_stopped"));
      if (!o.hands) return mute(t("st_later"));
      const why = Object.values(o.hands).map((x) => whyNotMeasured(tr, x.result)).find((w) => w !== null) ?? null;
      return why ? flag(t("st_not_measured"), why) : { badge: badge({ text: t("st_measured"), icon: "check" }), why: null, problem: false };
    }
  }
}

export function doneScreen(tr: Translator, rows: DoneRow[], on: { redo(index: number): void; done(): void }): HTMLElement {
  const t = tr.t.bind(tr);
  const list = h("div", null);
  rows.forEach((r, i) => {
    const s = status(tr, r.outcome);
    const hands = handsOf(r.step.hand);
    const measured = r.outcome?.kind === "saved" && r.outcome.hands;
    const marks = h(
      "span",
      { style: "display:inline-flex;gap:4px;width:28px", "aria-hidden": "true" },
      // filled: measured; hollow: measured, framed differently; amber: a problem; none: nothing measured yet
      ...hands.map((hand) => {
        if (s.problem) return mark("flag");
        if (!measured || !isMeasured(r.outcome?.kind === "saved" ? r.outcome.hands?.[hand]?.result : undefined)) return null;
        return mark(hand, r.differentFraming[hand] ? "hollow" : "filled");
      }),
    );
    const subs = [s.why, Object.values(r.differentFraming).some(Boolean) ? t("differentFraming") : null].filter(Boolean).join(" · ");
    const handText = r.step.hand === "both" ? t("bothHands") : t(r.step.hand === "right" ? "rightHand" : "leftHand");
    const action =
      r.outcome?.kind === "not_saved"
        ? button({ label: t("downloadRecording"), size: "small", variant: "secondary", icon: "export", onClick: () => download((r.outcome as { session: Session }).session) })
        : r.outcome?.kind === "saving"
          ? null
          : button({ label: t("redo"), size: "small", variant: "ghost", onClick: () => on.redo(i) });
    list.append(stepRow({ mark: marks, title: `${poseName(tr, r.step.pose)} · ${handText}`, sub: subs || undefined, status: s.badge, action }));
  });
  return h(
    "div",
    { class: "sm-page" },
    h("div", { class: "sm-stack" }, h("h1", { class: "sm-title" }, t("doneTitle")), h("p", { class: "sm-small" }, t("doneSub"))),
    card(list),
    h("div", { style: "flex-grow:1" }),
    button({ label: t("done"), icon: "check", block: true, onClick: () => on.done() }),
  );
}
