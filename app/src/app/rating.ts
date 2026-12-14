// Before the scan: the rating (before anything is measured), a comment, the length and how fingers pointing (pose 3) is recorded.
import { planSteps, type Pointing } from "../capture/poses";
import { button, card, ratingScale, segmented, textField } from "../ui/components";
import { h } from "../ui/dom";
import type { Translator } from "../ui/i18n";
import { icon } from "../ui/icons";
import { wordmark } from "../ui/wordmark";

export interface ScanChoice {
  rating: number;
  comment: string;
  durationS: 30 | 60;
  pointing: Pointing;
}

const PREFS = "seismo.scanPrefs";

/** The length and fingers pointing choice made last time. */
function lastChoice(): Pick<ScanChoice, "durationS" | "pointing"> {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) ?? "{}");
    return { durationS: p.durationS === 60 ? 60 : 30, pointing: p.pointing === "each" ? "each" : "together" };
  } catch {
    return { durationS: 30, pointing: "together" };
  }
}

function remember(c: Pick<ScanChoice, "durationS" | "pointing">): void {
  try {
    localStorage.setItem(PREFS, JSON.stringify(c));
  } catch {
    // private mode: not remembered
  }
}

/** start is called straight from the tap, so the camera can be asked for in it (iOS). */
export function ratingScreen(tr: Translator, o: { onBack: () => void; onStart: (c: ScanChoice) => void }): HTMLElement {
  const t = tr.t.bind(tr);
  let { durationS, pointing } = lastChoice();
  const start = button({ label: t("startScan"), icon: "scan", block: true, disabled: true }) as HTMLButtonElement;
  const summary = h("p", { style: "font-weight:600" });
  const showSummary = () => {
    const n = planSteps(pointing).length;
    summary.textContent = t("scanLength", { n, m: Math.round((n * (durationS + 15)) / 60) });
  };
  const scale = ratingScale({
    label: t("ratingAria"),
    onChange: () => {
      start.disabled = false;
      start.classList.remove("disabled");
    },
  });
  const note = textField({ id: "scan-note", label: t("noteLabel"), placeholder: t("notePlaceholder") });
  const length = segmented<30 | 60>({
    label: t("eachRecording"),
    options: [{ value: 30, text: "30 s" }, { value: 60, text: "60 s" }],
    value: durationS,
    onChange: (v) => ((durationS = v), showSummary()),
  });
  const pointingSeg = segmented<Pointing>({
    label: t("pointingLabel"),
    options: [{ value: "together", text: t("pointingTogether") }, { value: "each", text: t("pointingEach") }],
    value: pointing,
    onChange: (v) => ((pointing = v), showSummary()),
  });
  showSummary();
  start.addEventListener("click", () => {
    if (scale.value === null) return;
    remember({ durationS, pointing });
    o.onStart({ rating: scale.value, comment: note.value.trim(), durationS, pointing });
  });
  const today = new Intl.DateTimeFormat(tr.lang === "ro" ? "ro-RO" : "en-GB", { weekday: "short", day: "numeric", month: "short" }).format(new Date());

  return h(
    "div",
    { class: "sm-page" },
    h("header", { class: "sm-header" }, wordmark(), button({ label: t("back"), variant: "ghost", size: "small", onClick: o.onBack })),
    h("div", { class: "sm-stack" }, h("p", { class: "sm-label" }, today), h("h1", { class: "sm-title" }, t("ratingTitle")), h("p", { class: "sm-small" }, t("ratingScaleNote"))),
    scale.el,
    note.el,
    h("div", { class: "sm-stack" }, h("p", { class: "sm-label" }, t("eachRecording")), length.el),
    h("div", { class: "sm-stack" }, h("p", { class: "sm-label" }, t("pointingLabel")), pointingSeg.el),
    card(
      h("div", { style: "display:flex;gap:12px;align-items:flex-start" },
        h("span", { class: "is-right", style: "padding-top:2px" }, icon("timer")),
        h("div", { class: "sm-stack", style: "gap:2px" }, summary, h("p", { class: "sm-small" }, t("propPhone")))),
    ),
    h("div", { style: "flex-grow:1" }),
    start,
    h("p", { class: "sm-small" }, t("notMedical")),
  );
}
