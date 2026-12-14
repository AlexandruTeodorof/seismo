// One scan: the rating, the comment (editable), every recording with its numbers, and delete.
import { handsOf } from "../capture/poses";
import { badge, button, card, metricTable, sheet, stepRow, textField } from "../ui/components";
import { h } from "../ui/dom";
import type { Key, Translator } from "../ui/i18n";
import { wordmark } from "../ui/wordmark";
import { THUMB_HIDDEN_IN, type FingerNumbers, type HandDetail, type RecordingDetail, type ScanDetail } from "./historyModel";
import { markEl } from "./historyScreen";
import { num1, poseName, scanWhen, whyNotMeasured } from "./text";

export interface ScanDetailHandlers {
  back(): void;
  saveComment(comment: string): Promise<void>;
  deleteScan(): void; // after the user confirmed
}

const withUnit = (value: string, unit: string) => h("span", null, value, h("span", { class: "sm-cell-unit" }, unit));

/** "Ring", "Thumb · less certain" (often hidden in this pose), "Ring · uncertain" (mostly tracking jitter). */
function rowName(tr: Translator, f: FingerNumbers): string {
  const name = tr.t(`finger_${f.finger}` as Key);
  if (f.uncertain) return `${name} · ${tr.t("uncertain")}`;
  return f.lessCertain ? `${name} · ${tr.t("lessCertain")}` : name;
}

function handBlock(tr: Translator, d: HandDetail, showHand: boolean): HTMLElement {
  const t = tr.t.bind(tr);
  const handName = t(d.hand === "right" ? "rightHand" : "leftHand");
  const head = showHand ? h("p", { class: "sm-label", style: `color:var(--sm-${d.hand})` }, handName) : null;
  if (!d.fingers) {
    const why = d.result === undefined ? t("notAnalysed") : whyNotMeasured(tr, d.result);
    return h("div", { class: "sm-stack", style: "gap:4px" }, head, h("p", { class: "sm-small" }, why ?? ""));
  }
  return h(
    "div",
    { class: "sm-stack", style: "gap:4px" },
    head,
    metricTable({
      caption: handName,
      head: [t("colFinger"), t("colHz"), t("colSize")],
      rows: d.fingers.map((f) => [rowName(tr, f), withUnit(num1(tr, f.hz), "Hz"), withUnit(f.uncertain && f.sizePct !== null ? `≤ ${num1(tr, f.sizePct)}` : num1(tr, f.sizePct), t("unitPctHand"))]),
    }),
  );
}

function recording(tr: Translator, r: RecordingDetail): HTMLElement {
  const t = tr.t.bind(tr);
  const { step } = r;
  const handText = step.hand === "both" ? t("bothHands") : t(step.hand === "right" ? "rightHand" : "leftHand");
  const framing = r.hands.some((x) => x.mark === "framing");
  const sub = [r.replaced ? t("replaced") : null, step.aborted !== null ? t("st_stopped") : null, framing ? t("differentFraming") : null].filter(Boolean).join(" · ");
  const measured = r.hands.every((x) => x.mark === "measured" || x.mark === "framing");
  const pending = r.hands.some((x) => x.mark === "pending");
  const status = pending
    ? badge({ text: t("st_later"), tone: "mute" })
    : measured
      ? badge({ text: t("st_measured"), icon: "check" })
      : badge({ text: t("st_not_measured"), tone: "flag", icon: "flag" });
  const marks = h("span", { style: "display:inline-flex;gap:4px;width:28px", "aria-hidden": "true" }, ...r.hands.map((x) => markEl(x.hand, x.mark)));
  return h(
    "div",
    { class: "sm-stack", style: `gap:8px;padding-bottom:14px;${r.replaced ? "opacity:.6" : ""}` },
    stepRow({ mark: marks, title: `${poseName(tr, step.pose)} · ${handText}`, sub: sub || undefined, status }),
    ...r.hands.map((x) => handBlock(tr, x, handsOf(step.hand).length > 1)),
    THUMB_HIDDEN_IN.includes(step.pose) && r.hands.some((x) => x.fingers) ? h("p", { class: "sm-small" }, t("thumbNote")) : null,
    r.hands.some((x) => x.fingers?.some((f) => f.uncertain === "small")) ? h("p", { class: "sm-small" }, t("uncertainNote")) : null,
    r.hands.some((x) => x.fingers?.some((f) => f.uncertain === "noise_unknown")) ? h("p", { class: "sm-small" }, t("noiseUnknownNote")) : null,
  );
}

export function scanDetailScreen(tr: Translator, d: ScanDetail, on: ScanDetailHandlers): HTMLElement {
  const t = tr.t.bind(tr);
  const comment = textField({ id: "scan-comment", label: t("comment"), placeholder: t("notePlaceholder"), value: d.scan.comment });
  const saved = h("span", { class: "sm-small", "aria-live": "polite" });
  const save = button({ label: t("saveComment"), size: "small", variant: "secondary" }) as HTMLButtonElement;
  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      await on.saveComment(comment.value.trim());
      saved.textContent = t("commentSaved");
    } catch {
      saved.textContent = t("saveFailed");
    } finally {
      save.disabled = false;
    }
  });
  comment.input.addEventListener("input", () => (saved.textContent = ""));
  const del = button({ label: t("deleteScan"), variant: "ghost", size: "small" });
  del.addEventListener("click", () =>
    document.body.append(
      sheet({
        title: t("deleteScanTitle"),
        body: t("deleteScanBody"),
        actions: [{ label: t("delete"), onClick: () => on.deleteScan() }, { label: t("cancel"), variant: "secondary" }],
      }),
    ),
  );
  const skippedNames = d.skipped.map((s) => `${poseName(tr, s.pose)} (${s.hand === "both" ? t("bothHands") : t(s.hand === "right" ? "rightHand" : "leftHand")})`);
  return h(
    "div",
    { class: "sm-page" },
    h("header", { class: "sm-header" }, wordmark(), button({ label: t("back"), variant: "ghost", size: "small", onClick: on.back })),
    h("div", { class: "sm-stack" },
      h("h1", { class: "sm-title" }, scanWhen(tr, d.scan.startedAt, d.scan.utcOffsetMin)),
      h("p", { class: "sm-small" }, t("ratingBefore"), " ", h("span", { class: "sm-num", style: "color:var(--sm-text)" }, `${d.scan.rating} / 10`))),
    h("div", { class: "sm-stack" }, comment.el, h("div", { style: "display:flex;gap:12px;align-items:center" }, save, saved)),
    h("div", { class: "sm-stack" },
      h("p", { class: "sm-label" }, t("recordings")),
      card(...d.recordings.map((r) => recording(tr, r))),
      skippedNames.length ? h("p", { class: "sm-small" }, t("skippedList", { list: skippedNames.join(", ") })) : null,
      h("p", { class: "sm-small" }, t("sizeNote"))),
    h("div", { style: "flex-grow:1" }),
    del,
    h("p", { class: "sm-small" }, t("notMedical")),
  );
}
