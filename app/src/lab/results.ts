// Results table and landmark export for the capture lab.
import type { HandResult, SessionAnalysis } from "../capture/analyzeSession";
import { serializeSession, type Session } from "../capture/session";
import type { SignalMetrics } from "../dsp/analyze";
import { tremorSize } from "../dsp/spectral";
import { FINGERS } from "../dsp/types";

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

/** The size the app shows: jitter removed and the resampling loss corrected (an upper bound, "at most", when uncertain). */
function tremor(m: SignalMetrics | null, sourceFps: number): string {
  if (!m) return "—";
  const r = tremorSize(m, sourceFps);
  return (r.uncertain ? "≤ " : "") + pct(r.rms) + (r.uncertain ? " uncertain" : "");
}

function signalRow(name: string, m: SignalMetrics | null, sourceFps: number): HTMLTableRowElement {
  return row([
    name,
    fmt(m?.peakHz, 2),
    fmt(m?.regularity, 2),
    fmt(m?.tsi, 2),
    pct(m?.rmsAmplitude),
    pct(m?.jitterRms),
    tremor(m, sourceFps),
    pct(m?.slowRms),
  ]);
}

const REASON_TEXT: Record<string, string> = {
  incomplete: "Not measured: the recording must reach 29.5 seconds.",
  wrong_hand: "Not measured: check which hand you used.",
};

function handSection(label: string, r: HandResult): HTMLElement {
  const sec = el("section");
  sec.append(el("h3", `${label} hand`));
  if (r === null) {
    sec.append(el("p", "not seen"));
    return sec;
  }
  if ("reason" in r) {
    sec.append(el("p", REASON_TEXT[r.reason] ?? `Insufficient: ${r.reason}`));
    return sec;
  }
  sec.append(el("p", `sourceFps ${r.sourceFps.toFixed(1)}   missingFraction ${(r.missingFraction * 100).toFixed(1)}%`));
  const table = el("table");
  table.append(row(["signal", "peak Hz", "regularity", "TSI", "movement", "jitter", "tremor (jitter out, loss corrected)", "slow (0.5-2 Hz)"], true));
  table.append(signalRow("wrist", r.wrist, r.sourceFps));
  for (const f of FINGERS) table.append(signalRow(`${f} tip`, r.fingers[f].tip, r.sourceFps));
  sec.append(table);
  return sec;
}

export function renderResults(container: HTMLElement, a: SessionAnalysis, meta: Session["meta"]): void {
  container.replaceChildren();
  container.append(el("p", `Recorded ${meta.createdAt} (${meta.source}, ${meta.imageWidth}x${meta.imageHeight}, ${meta.delegate})`));
  if (a.aborted !== null) {
    container.append(el("p", `Aborted: ${a.aborted}`));
  }
  container.append(handSection("left", a.left), handSection("right", a.right));
  container.append(
    el(
      "p",
      "Measured from second 2 to 29.5. Movement is approximate, as a share of hand size (wrist to middle knuckle). Jitter = shaking added by the hand tracking, estimated from the fastest movement in this recording, so jerks, or a tremor faster than about 6.5 Hz, may be partly counted as jitter. For trends, compare recordings of the same length. Uncertain = jitter may explain half of the movement or more. Slow movement still includes jitter, and may be slow tremor or the hand drifting.",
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
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // iOS reads the file only after the user confirms
}
