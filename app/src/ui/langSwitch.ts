// The RO / EN switch, shown on every page.
import type { Lang } from "../capture/cues";
import { segmented } from "./components";
import { h } from "./dom";
import type { Translator } from "./i18n";

export function langSwitch(tr: Translator): HTMLElement {
  const seg = segmented<Lang>({
    label: tr.t("language"),
    options: [{ value: "ro", text: "RO" }, { value: "en", text: "EN" }],
    value: tr.lang,
    onChange: (l) => tr.set(l),
  });
  return h("div", { class: "sm-lang" }, seg.el);
}
