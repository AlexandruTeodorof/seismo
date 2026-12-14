// The neurologist's PDF: pick the period, an optional milestone to compare before and after, the part in the charts,
// and an optional name; then the PDF is made on the phone and shared or downloaded.
import type { History } from "../store/types";
import { button, inputField, periodPicker, selectField, type PeriodChoice } from "../ui/components";
import { h } from "../ui/dom";
import type { Key, Translator } from "../ui/i18n";
import { wordmark } from "../ui/wordmark";
import type { BackupOutcome } from "./historyScreen";
import { SHOWN_PARTS, type Part } from "./historyModel";
import type { ReportOptions } from "./report";
import { dayLabel } from "./text";
import type { Period } from "./trendModel";

export interface ReportHandlers {
  back(): void;
  make(o: Omit<ReportOptions, "today" | "appVersion">): Promise<BackupOutcome>;
}

export function reportScreen(tr: Translator, history: History, start: { period: Period; part: Part }, on: ReportHandlers): HTMLElement {
  const t = tr.t.bind(tr);
  let period: Period | null = start.period; // null: "dates" without both dates
  const picker = periodPicker({
    id: "r-period", label: t("rPeriod"), fromLabel: t("pFrom"), toLabel: t("pTo"), bothDates: t("pBothDates"),
    texts: { week: t("pWeek"), month: t("pMonth"), year: t("pYear"), all: t("pAll"), dates: t("pDates") },
    value: ("from" in period ? "dates" : period.preset) as PeriodChoice,
    from: "from" in period ? period.from : undefined, to: "from" in period ? period.to : undefined,
    onChange: (c, days) => {
      period = c === "dates" ? days ?? null : { preset: c };
      changed();
    },
  });
  const milestones = [...history.milestones].sort((a, b) => b.date.localeCompare(a.date));
  const compare = selectField<string>({
    id: "r-compare", label: t("rCompare"), value: "",
    options: [{ value: "", text: t("rNoCompare") }, ...milestones.map((m) => ({ value: m.id, text: `${dayLabel(tr, m.date)} · ${m.name || t(`ms_${m.type}` as Key)}` }))],
  });
  const part = selectField<Part>({ id: "r-part", label: t("rPart"), value: start.part, options: SHOWN_PARTS.map((p) => ({ value: p, text: t(`finger_${p}` as Key) })) });
  const name = inputField({ id: "r-name", label: t("rName") });
  const status = h("p", { class: "sm-small", role: "status" });
  const make = button({ label: t("rMake"), icon: "export", block: true, onClick: () => void go() }) as HTMLButtonElement;
  let busy = false;
  /** Any change of the options: a PDF kept for a second tap was made for the old ones, so the button says Make again. */
  function changed(): void {
    make.disabled = busy || period === null;
    if (!busy) {
      make.lastChild!.textContent = t("rMake");
      status.textContent = "";
    }
  }
  for (const f of [compare.select, part.select, name.input]) f.addEventListener("input", changed);

  async function go(): Promise<void> {
    if (period === null) return;
    busy = true;
    make.disabled = true;
    status.textContent = t("rMaking");
    const out = await on.make({ period, compareId: compare.value || null, part: part.value, name: name.value });
    busy = false;
    make.disabled = period === null;
    status.textContent = out === "saved" ? t("rSaved") : out === "tap_again" ? t("rTapAgain") : out === "failed" ? t("rFailed") : "";
    make.lastChild!.textContent = t(out === "tap_again" ? "rShare" : "rMake");
  }

  return h(
    "div",
    { class: "sm-page" },
    h("header", { class: "sm-header" }, wordmark(), button({ label: t("back"), variant: "ghost", size: "small", onClick: on.back })),
    h("div", { class: "sm-stack" }, h("h1", { class: "sm-title" }, t("openReport")), h("p", { class: "sm-small" }, t("rSub"))),
    h("div", { class: "sm-stack", style: "gap:14px" }, picker.el, milestones.length ? compare.el : null, part.el, name.el),
    make,
    status,
    h("p", { class: "sm-small", style: "margin-top:auto" }, t("notMedical")),
  );
}
