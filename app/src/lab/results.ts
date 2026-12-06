// Results table and landmark export for the capture lab.
import type { analyzeSession, HandResult } from "../capture/analyzeSession";
import { serializeSession, type Session } from "../capture/session";
import type { SignalMetrics } from "../dsp/analyze";
import { FINGERS } from "../dsp/types";

export type SessionAnalysis = ReturnType<typeof analyzeSession>;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  return e;
}

const fmt = (v: number | null | undefined, digits: number) => (v === null || v === undefined ? "—" : v.toFixed(digits));

function row(cells: string[], header = false): HTMLTableRowElement {
  const tr = el("tr");
  for (const c of cells) tr.append(el(header ? "th" : "td", c));
  return tr;
}

function signalRow(name: string, m: SignalMetrics | null): HTMLTableRowElement {
  return row([name, fmt(m?.peakHz, 2), fmt(m?.regularity, 2), fmt(m?.tsi, 2)]);
}

function handSection(label: string, r: HandResult): HTMLElement {
  const sec = el("section");
  sec.append(el("h3", `${label} hand`));
  if (r === null) {
    sec.append(el("p", "not seen"));
    return sec;
  }
  if ("reason" in r) {
    sec.append(el("p", `Insufficient: ${r.reason}`));
    return sec;
  }
  sec.append(el("p", `sourceFps ${r.sourceFps.toFixed(1)}   missingFraction ${(r.missingFraction * 100).toFixed(1)}%`));
  const table = el("table");
  table.append(row(["signal", "peak Hz", "regularity", "TSI"], true));
  table.append(signalRow("wrist", r.wrist));
  for (const f of FINGERS) table.append(signalRow(`${f} tip`, r.fingers[f].tip));
  sec.append(table);
  return sec;
}

export function renderResults(container: HTMLElement, a: SessionAnalysis, meta: Session["meta"]): void {
  container.replaceChildren();
  container.append(el("p", `Recorded ${meta.createdAt} (${meta.source}, ${meta.imageWidth}x${meta.imageHeight}, ${meta.delegate})`));
  if (a.aborted !== null) {
    container.append(el("p", `Aborted: ${a.aborted} — no metrics.`));
    return;
  }
  container.append(handSection("left", a.left), handSection("right", a.right));
}

export function exportFileName(s: Session): string {
  return `seismo-landmarks-${s.meta.createdAt.replace(/:/g, "-")}.json`;
}

export function downloadSession(s: Session): void {
  const blob = new Blob([serializeSession(s)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = exportFileName(s);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
