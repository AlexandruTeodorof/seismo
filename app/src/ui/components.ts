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
export function mark(kind: HandLabel | "flag", variant: "filled" | "hollow" = "filled"): HTMLSpanElement {
  if (kind === "flag") return h("span", { class: "sm-mark flag" });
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

export function textField(o: { id: string; label: string; placeholder?: string; rows?: number }) {
  const input = h("textarea", { id: o.id, rows: o.rows ?? 2, placeholder: o.placeholder });
  const el = h("div", { class: "sm-field" }, h("label", { for: o.id, class: "sm-label" }, o.label), input);
  return { el, input, get value() { return input.value; } };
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
