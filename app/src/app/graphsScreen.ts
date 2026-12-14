// The graphs: one pose and one part (a fingertip or the wrist), both hands on one chart, the usual range, and the
// rating on the same dates, with milestones as lines.
import { POSES, type Pose } from "../capture/poses";
import type { History } from "../store/types";
import { button, mark, periodPicker, segmented, selectField, type PeriodChoice } from "../ui/components";
import { h } from "../ui/dom";
import type { Key, Translator } from "../ui/i18n";
import { trendChart, type ChartLine, type ChartMark } from "../ui/trendChart";
import { wordmark } from "../ui/wordmark";
import { HANDS, SHOWN_PARTS, type Part } from "./historyModel";
import { poseName } from "./text";
import { milestonesIn, MIN_USUAL, ratingPoints, trendPoints, usualRange, type Period, type TrendPoint } from "./trendModel";

/** What the graphs show; kept by the caller, so going back to the graphs finds them as they were. */
export interface GraphState {
  pose: Pose;
  part: Part;
  measure: "sizePct" | "hz";
  shown: Period;
  usual: Period;
}

export const DEFAULT_GRAPHS: GraphState = { pose: "fingers_up", part: "middle", measure: "sizePct", shown: { preset: "month" }, usual: { preset: "month" } };

export interface GraphHandlers {
  back(): void;
  report(): void;
}

const locale = (tr: Translator) => (tr.lang === "ro" ? "ro-RO" : "en-GB");

/** Movement in % of hand size: two decimals below 1, one above. Frequency in Hz, one decimal. */
export function formatValue(tr: Translator, measure: GraphState["measure"], v: number): string {
  const digits = measure === "hz" || v >= 1 ? 1 : 2;
  const n = new Intl.NumberFormat(locale(tr), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
  return measure === "hz" ? `${n} Hz` : `${n}%`;
}

const choiceOf = (p: Period): PeriodChoice => ("from" in p ? "dates" : p.preset);

export function graphsScreen(tr: Translator, history: History, today: string, state: GraphState, on: GraphHandlers): { el: HTMLElement; destroy(): void } {
  const t = tr.t.bind(tr);
  const fmt = (v: number) => formatValue(tr, state.measure, v);
  const dateLabel = (at: number) => new Intl.DateTimeFormat(locale(tr), { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(at);
  const dayTick = (at: number) => new Intl.DateTimeFormat(locale(tr), { day: "numeric", month: "short" }).format(at);
  const partName = (p: Part) => t(`finger_${p}` as Key).split(" · ")[0]!;
  let charts: { destroy(): void }[] = [];

  const area = h("div", { class: "sm-stack", style: "gap:16px" });

  const period = (id: string, label: Key, get: () => Period, set: (p: Period) => void) => {
    const p = get();
    return periodPicker({
      id, label: t(label), fromLabel: t("pFrom"), toLabel: t("pTo"), bothDates: t("pBothDates"),
      texts: { week: t("pWeek"), month: t("pMonth"), year: t("pYear"), all: t("pAll"), dates: t("pDates") },
      value: choiceOf(p), from: "from" in p ? p.from : undefined, to: "from" in p ? p.to : undefined,
      onChange: (c, days) => {
        if (c === "dates" && !days) return; // the last period stays drawn until both dates are set
        set(c === "dates" ? days! : { preset: c });
        draw();
      },
    }).el;
  };

  const usualLine = (points: TrendPoint[], hand: (typeof HANDS)[number]) => {
    const r = usualRange(points, hand, state.measure);
    const handName = t(hand === "right" ? "rightHand" : "leftHand");
    const text = "tooFew" in r
      ? t("gTooFew", { hand: handName, n: r.n, min: MIN_USUAL })
      : t("gUsual", { hand: handName, median: fmt(r.median), low: fmt(r.low), high: fmt(r.high), n: r.n });
    return { r, el: h("p", { class: "sm-small", style: "display:flex;gap:8px;align-items:baseline" }, mark(hand), text) };
  };

  // built once, outside draw, so a half-made choice of dates survives a redraw
  const usualPicker = period("g-usual", "gUsualFrom", () => state.usual, (p) => (state.usual = p));

  function draw(): void {
    charts.forEach((c) => c.destroy());
    charts = [];
    const shown = trendPoints(history, state.pose, state.part, state.shown, today);
    const usualPts = trendPoints(history, state.pose, state.part, state.usual, today);
    const usual = HANDS.map((hand) => usualLine(usualPts, hand));
    const lines: ChartLine[] = HANDS.map((hand, i) => {
      const r = usual[i]!.r;
      return {
        key: hand,
        label: t(hand === "right" ? "gR" : "gL"),
        points: shown.filter((p) => p.hand === hand).map((p) => ({ at: p.at, value: p[state.measure], hollow: p.uncertain || p.framingDifferent })),
        band: "tooFew" in r ? null : { low: r.low, high: r.high, median: r.median },
      };
    });
    const marks: ChartMark[] = milestonesIn(history, state.shown, today).map((m) => ({
      at: new Date(`${m.date}T00:00:00`).getTime(),
      label: m.name || t(`ms_${m.type}` as Key),
    }));
    const measureName = t(state.measure === "hz" ? "gFrequency" : "gMovement");
    const main = trendChart({
      ariaLabel: t("gChartAria", { measure: measureName, part: partName(state.part), pose: poseName(tr, state.pose) }),
      lines, marks, log: state.measure === "sizePct", format: fmt, dateLabel, dayTick, emptyText: t("gEmpty"), hint: t("gHint"),
    });
    const rating = trendChart({
      ariaLabel: t("gRatingAria"),
      lines: [{ key: "rating", label: t("gRating"), points: ratingPoints(history, state.shown, today).map((r) => ({ at: r.at, value: r.rating, hollow: false })) }],
      marks, log: false, yRange: [0, 10], height: 140, format: (v) => String(Math.round(v)), dateLabel, dayTick, emptyText: t("gEmpty"), hint: t("gHint"),
    });
    charts = [main, rating];
    const legendItem = (m: HTMLElement, text: string) => h("p", { class: "sm-small", style: "display:flex;align-items:center;gap:6px" }, m, text);
    area.replaceChildren(
      h("h2", { class: "sm-h2" }, t("gTitle", { part: partName(state.part), pose: poseName(tr, state.pose) })),
      h("div", { style: "display:flex;flex-wrap:wrap;gap:8px 14px" },
        legendItem(mark("right"), t("legendRight")),
        legendItem(mark("left"), t("legendLeft")),
        legendItem(mark("right", "hollow"), t("gLegendUnsure"))),
      main.el,
      h("p", { class: "sm-small" }, t("gLegendBand")),
      ...usual.map((u) => u.el),
      h("p", { class: "sm-small" }, t("gUsualNote")),
      ...(state.measure === "sizePct" ? [h("p", { class: "sm-small" }, t("gLogNote"))] : []),
      usualPicker,
      h("h2", { class: "sm-h2" }, t("gRating")),
      rating.el,
    );
  }

  const poseSelect = selectField<Pose>({ id: "g-pose", label: t("gPose"), value: state.pose, options: POSES.map((p) => ({ value: p, text: poseName(tr, p) })) });
  poseSelect.select.addEventListener("change", () => { state.pose = poseSelect.value; draw(); });
  const partSelect = selectField<Part>({ id: "g-part", label: t("gPart"), value: state.part, options: SHOWN_PARTS.map((p) => ({ value: p, text: t(`finger_${p}` as Key) })) });
  partSelect.select.addEventListener("change", () => { state.part = partSelect.value; draw(); });
  const measure = segmented<GraphState["measure"]>({
    label: t("gMeasure"), value: state.measure,
    options: [{ value: "sizePct", text: t("gMovement") }, { value: "hz", text: t("gFrequency") }],
    onChange: (v) => { state.measure = v; draw(); },
  });

  const el = h(
    "div",
    { class: "sm-page" },
    h("header", { class: "sm-header" }, wordmark(), button({ label: t("back"), variant: "ghost", size: "small", onClick: on.back })),
    h("h1", { class: "sm-title" }, t("graphs")),
    h("div", { class: "sm-stack", style: "gap:14px" },
      h("div", { style: "display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px" }, poseSelect.el, partSelect.el),
      measure.el,
      period("g-shown", "gShown", () => state.shown, (p) => (state.shown = p))),
    area,
    button({ label: t("openReport"), icon: "export", variant: "secondary", block: true, onClick: on.report }),
    h("p", { class: "sm-small", style: "margin-top:auto" }, t("notMedical")),
  );
  draw();
  return { el, destroy: () => charts.forEach((c) => c.destroy()) };
}
