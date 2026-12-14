// The Seismo app. Stage A: the shell only; the scan (Stage B) and history (Stage C) screens come next.
import "../ui/seismo.css";
import { button, card } from "../ui/components";
import { h } from "../ui/dom";
import { pageTranslator } from "../ui/i18n";
import { langSwitch } from "../ui/langSwitch";
import { wordmark } from "../ui/wordmark";

const tr = pageTranslator();
const root = document.getElementById("app")!;

function render(): void {
  const t = tr.t.bind(tr);
  root.className = "sm-page";
  root.replaceChildren(
    h("header", { class: "sm-header" }, wordmark(), langSwitch(tr)),
    h("div", { class: "sm-stack" }, h("h1", { class: "sm-title" }, t("appTagline"))),
    card(h("p", { class: "sm-small" }, t("scanComing"))),
    button({ label: t("startScan"), icon: "scan", block: true, disabled: true }),
    button({ label: t("openLab"), icon: "camera", variant: "secondary", block: true, href: "/lab" }),
    button({ label: t("openDesignSystem"), variant: "ghost", href: "/design-system" }),
    h("p", { class: "sm-small", style: "margin-top:auto" }, t("notMedical")),
  );
}

tr.onChange(render);
render();
