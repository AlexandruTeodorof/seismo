// Results table and landmark export for the capture lab.
import type { analyzeSession, HandResult } from "../capture/analyzeSession";
import { CALIBRATION, correctSize, sizeRatio, type Calibration, type SignalName } from "../capture/calibration";
import { serializeSession, type Session } from "../capture/session";
import type { HandLabel } from "../capture/types";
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

const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(2)}%`);

function corrected(rms: number | undefined, jitter: number | undefined): string {
  if (rms === undefined || jitter === undefined) return "—";
  const c = correctSize(rms, jitter);
  return pct(c.size) + (c.uncertain ? " uncertain" : "");
}

function signalRow(name: SignalName, m: SignalMetrics | null, c: Calibration | undefined): HTMLTableRowElement {
  const j = c?.jitter[name];
  return row([
    name === "wrist" ? name : `${name} tip`,
    fmt(m?.peakHz, 2),
    fmt(m?.regularity, 2),
    fmt(m?.tsi, 2),
    pct(m?.rmsAmplitude),
    corrected(m?.rmsAmplitude, j?.tremor),
    pct(m?.slowRms),
    corrected(m?.slowRms, j?.slow),
  ]);
}

function handSection(label: HandLabel, r: HandResult, s: Session): HTMLElement {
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
  const c = s.meta.calibration;
  table.append(row(["signal", "peak Hz", "regularity", "TSI", "movement", "jitter removed", "slow (0.5-2 Hz)", "slow, jitter removed"], true));
  table.append(signalRow("wrist", r.wrist, c));
  for (const f of FINGERS) table.append(signalRow(f, r.fingers[f].tip, c));
  sec.append(table);
  sec.append(el("p", c ? `Jitter removed using the photo calibration of ${new Date(c.createdAt).toLocaleString()}.` : "No photo calibration was in use."));
  const ratio = c ? sizeRatio(s, label, c) : null;
  if (ratio !== null && Math.abs(ratio - 1) > CALIBRATION.sizeTolerance) {
    sec.append(el("p", `Your hand was much ${ratio > 1 ? "nearer" : "farther"} than the photo, so the correction may be wrong. Calibrate again at this distance.`));
  }
  return sec;
}

export function renderResults(container: HTMLElement, a: SessionAnalysis, session: Session): void {
  const { meta } = session;
  container.replaceChildren();
  container.append(el("p", `Recorded ${meta.createdAt} (${meta.source}, ${meta.imageWidth}x${meta.imageHeight}, ${meta.delegate})`));
  if (a.aborted !== null) {
    container.append(el("p", `Aborted: ${a.aborted} — no metrics.`));
    return;
  }
  container.append(handSection("left", a.left, session), handSection("right", a.right, session));
  container.append(
    el(
      "p",
      "Movement is approximate, as a share of hand size (wrist to middle knuckle). Uncertain = jitter may explain half of it or more. Slow movement may be slow tremor or the hand drifting. For trends, compare recordings that used the same calibration.",
    ),
  );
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
