// The milestone form of the history: a new one, or one to edit.
import type { Milestone, MilestoneType } from "../store/types";
import { button, inputField, selectField, sheet, textField } from "../ui/components";
import { h } from "../ui/dom";
import type { Key, Translator } from "../ui/i18n";
import { wordmark } from "../ui/wordmark";
import { today } from "./text";

export const MILESTONE_TYPES: readonly MilestoneType[] = ["medication_started", "medication_changed", "medication_stopped", "injection", "visit", "other"];

const header = (tr: Translator, back: () => void) =>
  h("header", { class: "sm-header" }, wordmark(), button({ label: tr.t("back"), variant: "ghost", size: "small", onClick: back }));

export function milestoneScreen(
  tr: Translator,
  m: Milestone | null,
  on: { back(): void; save(m: Milestone): Promise<void>; delete(id: string): void },
): HTMLElement {
  const t = tr.t.bind(tr);
  const date = inputField({ id: "ms-date", label: t("msDate"), type: "date", value: m?.date ?? today() });
  const type = selectField<MilestoneType>({ id: "ms-type", label: t("msType"), value: m?.type ?? "medication_started", options: MILESTONE_TYPES.map((v) => ({ value: v, text: t(`ms_${v}` as Key) })) });
  const name = inputField({ id: "ms-name", label: t("msName"), placeholder: t("msNamePh"), value: m?.name });
  const dose = inputField({ id: "ms-dose", label: t("msDose"), placeholder: t("msDosePh"), value: m?.dose });
  const note = textField({ id: "ms-note", label: t("msNote"), value: m?.note });
  const problem = h("p", { class: "sm-small", "aria-live": "polite" });
  const save = button({ label: t("save"), icon: "check", block: true }) as HTMLButtonElement;
  save.addEventListener("click", async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value)) {
      problem.textContent = t("msDateMissing");
      return;
    }
    save.disabled = true;
    try {
      await on.save({ id: m?.id ?? crypto.randomUUID(), date: date.value, type: type.value, name: name.value.trim(), dose: dose.value.trim(), note: note.value.trim() });
    } catch {
      problem.textContent = t("saveFailed");
      save.disabled = false;
    }
  });
  const del = m
    ? button({
        label: t("delete"),
        variant: "ghost",
        size: "small",
        onClick: () =>
          document.body.append(sheet({ title: t("deleteMsTitle"), actions: [{ label: t("delete"), onClick: () => on.delete(m.id) }, { label: t("cancel"), variant: "secondary" }] })),
      })
    : null;
  return h(
    "div",
    { class: "sm-page" },
    header(tr, on.back),
    h("div", { class: "sm-stack" }, h("h1", { class: "sm-title" }, t("milestoneTitle")), h("p", { class: "sm-small" }, t("milestoneSub"))),
    date.el,
    type.el,
    name.el,
    dose.el,
    note.el,
    problem,
    h("div", { style: "flex-grow:1" }),
    save,
    del,
  );
}
