// The design system's parts. Styles are in seismo.css; every part is shown on the /design-system page.
import type { HandLabel } from "../capture/types";
import { h, svg, type Child } from "./dom";
import { icon, type IconName } from "./icons";

// ---- buttons ----
export interface ButtonOptions {
  label: string;
  variant?: "primary" | "secondary" | "ghost";
  size?: "small";
  icon?: IconName;
  block?: boolean;
  onCamera?: boolean; // over the camera picture
  disabled?: boolean;
  href?: string; // a link that looks like a button
  onClick?: (e: Event) => void;
}

export function button(o: ButtonOptions): HTMLButtonElement | HTMLAnchorElement {
  const cls = ["sm-btn", o.onCamera ? "on-camera" : (o.variant ?? "primary"), o.size, o.block && "block", o.disabled && "disabled"].filter(Boolean).join(" ");
  const children = [o.icon ? icon(o.icon, o.size === "small" ? 16 : 20) : null, o.label];
  if (o.href !== undefined) return h("a", { class: cls, href: o.href, onClick: o.onClick }, ...children);
  return h("button", { class: cls, type: "button", disabled: o.disabled, onClick: o.onClick }, ...children);
}

/** A round button with only an icon, mostly over the camera picture. */
export function iconButton(o: { icon: IconName; label: string; onClick?: (e: Event) => void }): HTMLButtonElement {
  return h("button", { class: "sm-icon-btn", type: "button", "aria-label": o.label, onClick: o.onClick }, icon(o.icon));
}

export type RecordState = "ready" | "armed" | "on";

/** The record button: ready (mint dot), armed (waiting for the hand: a mint ring), on (recording: a square). */
export function recordButton(state: RecordState, label: string, onClick?: (e: Event) => void) {
  const el = h("button", { type: "button", onClick }, h("i"));
  const set = (s: RecordState, l: string) => {
    el.className = s === "ready" ? "sm-rec" : `sm-rec ${s}`;
    el.setAttribute("aria-label", l);
  };
  set(state, label);
  return { el, set };
}

// ---- badges and marks ----
export type Tone = "right" | "left" | "flag" | "mute";

export function badge(o: { text: string; tone?: Tone; dot?: boolean; icon?: IconName; onCamera?: boolean }): HTMLSpanElement {
  const cls = ["sm-badge", o.tone && `is-${o.tone}`, o.onCamera && "on-camera"].filter(Boolean).join(" ");
  return h("span", { class: cls }, o.dot ? h("i") : null, o.icon ? icon(o.icon, 13) : null, o.text);
}

/** One recording in a history row: filled (measured), hollow (different framing), or the amber square (not measured). */
export function mark(kind: HandLabel | "flag" | "mute", variant: "filled" | "hollow" = "filled"): HTMLSpanElement {
  if (kind === "flag") return h("span", { class: "sm-mark flag" });
  if (kind === "mute") return h("span", { class: "sm-mark hollow is-mute" }); // skipped, or not analysed yet
  return h("span", { class: `sm-mark${variant === "hollow" ? " hollow" : ""} is-${kind}` });
}

/** Progress through a scan's recordings. */
export function dots(total: number, done: number) {
  const el = h("span", { class: "sm-dots", role: "img" });
  const set = (d: number) => {
    el.replaceChildren(...Array.from({ length: total }, (_, i) => h("span", { class: i < d ? "done" : i === d ? "now" : "" })));
    el.setAttribute("aria-label", `${Math.min(d + 1, total)} / ${total}`);
  };
  set(done);
  return { el, set };
}

const RING_R = 49;
const RING_C = 2 * Math.PI * RING_R;

/** Seconds left, as a ring in the hand's colour. */
export function countdown(totalS: number, hand: HandLabel = "right") {
  const ring = svg("circle", {
    cx: 56, cy: 56, r: RING_R, fill: "none", stroke: `var(--sm-${hand})`, "stroke-width": 7, "stroke-linecap": "round",
    "stroke-dasharray": RING_C.toFixed(2), transform: "rotate(-90 56 56)",
  });
  const num = h("span");
  const el = h(
    "div",
    { class: "sm-countdown", style: "position:relative;width:112px;height:112px;flex:none" },
    svg("svg", { width: 112, height: 112, viewBox: "0 0 112 112", "aria-hidden": "true" },
      svg("circle", { cx: 56, cy: 56, r: RING_R, fill: "none", stroke: "var(--sm-line)", "stroke-width": 7 }), ring),
    h("p", { class: "sm-num", style: "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:36px;line-height:1", role: "timer" },
      num, h("span", { class: "sm-unit" }, "s")),
  );
  const set = (secsLeft: number) => {
    const s = Math.max(0, Math.min(totalS, Math.ceil(secsLeft)));
    num.textContent = String(s);
    ring.setAttribute("stroke-dashoffset", (RING_C * (1 - s / totalS)).toFixed(2));
  };
  set(totalS);
  return { el, set };
}

// ---- inputs ----
export interface Choice<T> {
  value: T;
  text: string;
}

/** One choice of two or three, as radio buttons. */
export function segmented<T>(o: { label: string; options: Choice<T>[]; value: T; onChange?: (v: T) => void }) {
  let value = o.value;
  const buttons = o.options.map((opt) =>
    h("button", { type: "button", role: "radio", onClick: () => pick(opt.value) }, opt.text),
  );
  const el = h("div", { class: "sm-seg", role: "radiogroup", "aria-label": o.label }, ...buttons);
  const show = () =>
    o.options.forEach((opt, i) => {
      buttons[i]!.className = opt.value === value ? "is-on" : "";
      buttons[i]!.setAttribute("aria-checked", String(opt.value === value));
    });
  function pick(v: T) {
    value = v;
    show();
    o.onChange?.(v);
  }
  show();
  return { el, get value() { return value; } };
}

/** 0 to 10, starting unset: the user has to choose. */
export function ratingScale(o: { label: string; onChange?: (v: number) => void }) {
  let value: number | null = null;
  const buttons = Array.from({ length: 11 }, (_, n) =>
    h("button", { type: "button", role: "radio", "aria-checked": "false", onClick: () => pick(n) }, n),
  );
  const el = h("div", { class: "sm-scale", role: "radiogroup", "aria-label": o.label }, ...buttons);
  function pick(n: number) {
    value = n;
    buttons.forEach((b, i) => {
      b.className = i === n ? "is-on" : "";
      b.setAttribute("aria-checked", String(i === n));
    });
    o.onChange?.(n);
  }
  return { el, get value() { return value; } };
}

export function textField(o: { id: string; label: string; placeholder?: string; rows?: number; value?: string }) {
  const input = h("textarea", { id: o.id, rows: o.rows ?? 2, placeholder: o.placeholder });
  input.value = o.value ?? "";
  const el = h("div", { class: "sm-field" }, h("label", { for: o.id, class: "sm-label" }, o.label), input);
  return { el, input, get value() { return input.value; } };
}

/** A one-line field: text, or a date (the phone's own date picker). */
export function inputField(o: { id: string; label: string; type?: "text" | "date"; placeholder?: string; value?: string }) {
  const input = h("input", { id: o.id, type: o.type ?? "text", placeholder: o.placeholder });
  input.value = o.value ?? "";
  const el = h("div", { class: "sm-field" }, h("label", { for: o.id, class: "sm-label" }, o.label), input);
  return { el, input, get value() { return input.value; } };
}

/** A choice from a list too long for segmented(). */
export function selectField<T extends string>(o: { id: string; label: string; options: Choice<T>[]; value: T }) {
  const select = h("select", { id: o.id }, ...o.options.map((c) => h("option", { value: c.value }, c.text)));
  select.value = o.value;
  const el = h("div", { class: "sm-field" }, h("label", { for: o.id, class: "sm-label" }, o.label), select);
  return { el, select, get value() { return select.value as T; } };
}

export type PeriodChoice = "week" | "month" | "year" | "all" | "dates";

/**
 * A period: last week, month, year, all, or two dates (the phone's date pickers, shown only for "dates").
 * `onChange` gets the choice and, for "dates", both days (YYYY-MM-DD) once both are set.
 */
export function periodPicker(o: {
  id: string;
  label: string;
  texts: Record<PeriodChoice, string>;
  fromLabel: string;
  toLabel: string;
  bothDates: string; // shown while "dates" is picked without both dates
  value: PeriodChoice;
  from?: string;
  to?: string;
  /** On every change; "dates" without days means both dates are not set yet, so no period is picked. */
  onChange?: (choice: PeriodChoice, days?: { from: string; to: string }) => void;
}) {
  const from = inputField({ id: `${o.id}-from`, label: o.fromLabel, type: "date", value: o.from });
  const to = inputField({ id: `${o.id}-to`, label: o.toLabel, type: "date", value: o.to });
  const dates = h("div", { class: "sm-period-dates" }, from.el, to.el);
  const pending = h("p", { class: "sm-small" }, o.bothDates);
  const show = (c: PeriodChoice) => {
    dates.hidden = c !== "dates";
    pending.hidden = c !== "dates" || !!(from.value && to.value);
  };
  const emit = (c: PeriodChoice) => {
    show(c);
    if (c !== "dates") return o.onChange?.(c);
    o.onChange?.(c, from.value && to.value ? { from: from.value, to: to.value } : undefined);
  };
  const seg = segmented<PeriodChoice>({
    label: o.label,
    value: o.value,
    options: (["week", "month", "year", "all", "dates"] as const).map((v) => ({ value: v, text: o.texts[v] })),
    onChange: emit,
  });
  for (const f of [from, to]) f.input.addEventListener("change", () => emit("dates"));
  show(o.value);
  const el = h("div", { class: "sm-period" }, h("p", { class: "sm-label" }, o.label), seg.el, dates, pending);
  return { el, get value() { return seg.value; } };
}

// ---- surfaces ----
export const card = (...children: Child[]) => h("div", { class: "sm-card" }, ...children);
export const overlay = (...children: Child[]) => h("div", { class: "sm-overlay" }, ...children);

/** A question over the screen, with its answers; closes itself on an answer. */
export function sheet(o: { title: string; body?: string; actions: ButtonOptions[] }): HTMLDivElement {
  const titleId = `sm-sheet-${Math.random().toString(36).slice(2)}`;
  const el: HTMLDivElement = h(
    "div",
    { class: "sm-sheet-back" },
    h(
      "div",
      { class: "sm-sheet", role: "dialog", "aria-modal": "true", "aria-labelledby": titleId },
      h("p", { class: "sm-heading", id: titleId }, o.title),
      o.body ? h("p", { class: "sm-small" }, o.body) : null,
      h("div", { class: "sm-sheet-actions" }, ...o.actions.map((a) => button({ ...a, block: true, onClick: (e) => (el.remove(), a.onClick?.(e)) }))),
    ),
  );
  return el;
}

/** One step of a scan in a list: its mark, what it was, and what became of it. */
export function stepRow(o: { mark: HTMLElement; title: string; sub?: string; status: HTMLElement; action?: HTMLElement | null }): HTMLDivElement {
  return h(
    "div",
    { class: "sm-step-row" },
    o.mark,
    h("div", { class: "sm-step-text" }, h("p", { style: "font-weight:600" }, o.title), o.sub ? h("p", { class: "sm-small" }, o.sub) : null),
    h("div", { class: "sm-step-end" }, o.status, o.action ?? null),
  );
}

// ---- history (Stage C) ----

/** A small table of numbers: the first column names the row, the others are right-aligned numbers. */
export function metricTable(o: { caption?: string; head: string[]; rows: Child[][] }): HTMLTableElement {
  return h(
    "table",
    { class: "sm-table" },
    o.caption ? h("caption", { class: "sm-sr" }, o.caption) : null,
    h("thead", null, h("tr", null, ...o.head.map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", null, ...o.rows.map(([first, ...rest]) => h("tr", null, h("th", { scope: "row" }, first ?? ""), ...rest.map((c) => h("td", { class: "sm-num" }, c))))),
  );
}

/** A pose in a scan card: its icon over one mark per hand. */
export interface PoseCell {
  icon: IconName;
  label: string; // for screen readers: the pose and what became of each hand
  marks: HTMLElement[];
}

/** One scan in the history list: date, rating, a mark per pose and hand, and the comment. */
export function scanCard(o: { date: string; ratingLabel: string; rating: number; poses: PoseCell[]; note?: string; onClick?: () => void }): HTMLButtonElement {
  return h(
    "button",
    { type: "button", class: "sm-card sm-scan-card", onClick: o.onClick },
    h("div", { class: "sm-scan-card-top" }, h("p", { class: "sm-heading" }, o.date), h("p", { class: "sm-small" }, o.ratingLabel, " ", h("span", { class: "sm-num" }, String(o.rating)))),
    h("div", { class: "sm-pose-grid" }, ...o.poses.map((p) => h("div", { "aria-label": p.label, role: "img" }, h("span", { class: "is-mute" }, icon(p.icon, 18)), h("div", null, ...p.marks)))),
    o.note ? h("p", { class: "sm-small sm-clip" }, o.note) : null,
  );
}

/** A dated point between the scans: a milestone, or the phone setup changing. */
export function timelineRow(o: { icon: IconName; date: string; title: string; sub?: string; onClick?: () => void }): HTMLElement {
  const inner = [
    h("span", { class: "sm-timeline-icon" }, icon(o.icon, 16)),
    h("div", { class: "sm-step-text" }, h("p", { style: "font-weight:600" }, o.title), o.sub ? h("p", { class: "sm-small sm-clip" }, o.sub) : null),
    h("span", { class: "sm-small" }, o.date),
  ];
  return o.onClick ? h("button", { type: "button", class: "sm-timeline-row", onClick: o.onClick }, ...inner) : h("div", { class: "sm-timeline-row" }, ...inner);
}
