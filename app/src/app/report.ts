// The neurologist's PDF, made on the phone with pdf-lib (bundled; loaded only when a report is made). Light theme for
// print: right deep mint, left deep ice, no colour for good or bad. Fonts are the app's own (Inter, JetBrains Mono).
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { POSES } from "../capture/poses";
import type { HandLabel } from "../capture/types";
import { ALGORITHM_VERSION } from "../dsp/types";
import type { History } from "../store/types";
import type { Key, Translator } from "../ui/i18n";
import { logSplits } from "../ui/scales";
import { HANDS, type Part } from "./historyModel";
import { reportModel, type HandSummary, type ReportModel, type ReportSet } from "./reportModel";
import { dayLabel, poseName } from "./text";
import { ratingPoints, trendPoints, usualRange, type Period, type TrendPoint } from "./trendModel";

export interface ReportOptions {
  period: Period;
  compareId: string | null; // a milestone's id
  part: Part; // shown in the charts
  name: string;
  today: string;
  appVersion: string;
}

export interface ReportFonts {
  regular: Uint8Array;
  bold: Uint8Array;
  mono: Uint8Array;
}

const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { text: hex("#0A0F12"), sub: hex("#55636A"), line: hex("#D9E1DF"), right: hex("#087A5C"), left: hex("#2C6FB7"), white: rgb(1, 1, 1) };
const HAND_COLOR: Record<HandLabel, RGB> = { right: C.right, left: C.left };

const A4: [number, number] = [595.28, 841.89];
const M = 42; // margin
const W = A4[0] - 2 * M;
const FOOT = 34; // room kept at the bottom for the footer

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  mono: PDFFont;
}

/** Writes down the page, starting a new one when the next block does not fit. */
class Writer {
  pages: PDFPage[] = [];
  page!: PDFPage;
  y = 0;

  constructor(private doc: PDFDocument, readonly f: Fonts) {
    this.newPage();
  }

  newPage(): void {
    this.page = this.doc.addPage(A4);
    this.pages.push(this.page);
    this.y = A4[1] - M;
  }

  /** Room for `h` points, or a new page. */
  need(h: number): void {
    if (this.y - h < M + FOOT) this.newPage();
  }

  gap(h: number): void {
    this.y -= h;
  }

  lines(text: string, font: PDFFont, size: number, width = W): string[] {
    const out: string[] = [];
    for (const para of text.split("\n")) {
      let line = "";
      for (const word of para.split(" ")) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) > width && line) {
          out.push(line);
          line = word;
        } else line = next;
      }
      out.push(line);
    }
    return out;
  }

  text(text: string, o: { size?: number; font?: PDFFont; color?: RGB; x?: number; width?: number; lead?: number } = {}): void {
    const size = o.size ?? 9.5, font = o.font ?? this.f.regular, lead = o.lead ?? size * 1.4;
    for (const line of this.lines(text, font, size, o.width ?? W - (o.x ?? 0))) {
      this.need(lead);
      this.y -= lead;
      this.page.drawText(line, { x: M + (o.x ?? 0), y: this.y + (lead - size) / 2 + 1, size, font, color: o.color ?? C.text });
    }
  }

  heading(text: string, size = 13): void {
    this.need(size * 3);
    this.gap(size * 0.6);
    this.text(text, { size, font: this.f.bold });
    this.gap(2);
  }

  rule(): void {
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: M + W, y: this.y }, thickness: 0.6, color: C.line });
  }
}

export async function makeReport(h: History, o: ReportOptions, tr: Translator, fontBytes: ReportFonts): Promise<Uint8Array> {
  const t = tr.t.bind(tr);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const f: Fonts = {
    regular: await doc.embedFont(fontBytes.regular, { subset: true }),
    bold: await doc.embedFont(fontBytes.bold, { subset: true }),
    mono: await doc.embedFont(fontBytes.mono, { subset: true }),
  };
  doc.setTitle(t("pdfTitle"));
  doc.setCreator(`Seismo ${o.appVersion}`);
  doc.setProducer("Seismo");
  doc.setLanguage(tr.lang === "ro" ? "ro-RO" : "en-GB");

  const compare = o.compareId ? h.milestones.find((m) => m.id === o.compareId) ?? null : null;
  const model = reportModel(h, o.period, compare, o.today);
  const w = new Writer(doc, f);
  const num = (v: number, d: number) => new Intl.NumberFormat(tr.lang === "ro" ? "ro-RO" : "en-GB", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const size = (v: number) => num(v, v >= 1 ? 1 : 2);
  const partName = (p: Part) => t(`finger_${p}` as Key);
  const msLabel = (m: History["milestones"][number]) => [t(`ms_${m.type}` as Key), m.name, m.dose].filter(Boolean).join(" · ");

  header(w, t, model, o, compare ? `${msLabel(compare)}` : null, dayLabel.bind(null, tr));

  for (const set of model.sets) setTables(w, t, set, partName, num, size, dayLabel.bind(null, tr));

  // charts: each pose, the chosen part, over the whole period
  const marks = model.milestones.map((m) => ({ at: Date.parse(`${m.date}T12:00:00Z`), label: m.name || t(`ms_${m.type}` as Key) }));
  const span = timeSpan(model);
  POSES.forEach((pose, i) => {
    const pts = trendPoints(h, pose, o.part, o.period, o.today);
    w.need(170);
    w.heading(t("pdfChart", { part: partName(o.part).split(" · ")[0]!, pose: poseName(tr, pose) }), 11);
    if (i === 0) w.text(t("pdfChartNote"), { size: 8, color: C.sub });
    movementChart(w, pts, marks, span, size, (at) => dayLabel(tr, new Date(at).toISOString().slice(0, 10)), t("rNoScans"));
  });

  // rating
  w.need(130);
  w.heading(t("pdfRating"), 11);
  ratingChart(w, ratingPoints(h, o.period, o.today).map((r) => ({ at: r.at, v: r.rating })), marks, span, (at) => dayLabel(tr, new Date(at).toISOString().slice(0, 10)), t("rNoScans"));

  if (model.milestones.length) {
    w.heading(t("pdfMilestones"), 11);
    for (const m of model.milestones) w.text(`${dayLabel(tr, m.date)}  ${msLabel(m)}${m.note ? ` · ${m.note}` : ""}`, { size: 9 });
  }
  if (model.comments.length) {
    w.heading(t("pdfComments"), 11);
    for (const c of model.comments) w.text(`${dayLabel(tr, c.day)}  ${c.text}`, { size: 9 });
  }
  w.heading(t("pdfHow"), 11);
  w.text(t("pdfHowText"), { size: 8.5, color: C.sub });
  w.gap(6);
  w.text(t("pdfNotMedical"), { size: 9, font: f.bold });

  // footer on every page
  w.pages.forEach((p, i) => {
    const foot = `${t("pdfNotMedical").split(".")[0]}. · ${t("pdfPage", { n: i + 1, total: w.pages.length })}`;
    p.drawLine({ start: { x: M, y: M + 14 }, end: { x: M + W, y: M + 14 }, thickness: 0.5, color: C.line });
    p.drawText(foot, { x: M, y: M, size: 7.5, font: f.regular, color: C.sub });
  });
  return doc.save();
}

function header(w: Writer, t: Translator["t"], m: ReportModel, o: ReportOptions, compare: string | null, day: (d: string) => string): void {
  w.page.drawText("SEISMO", { x: M, y: w.y - 10, size: 10, font: w.f.mono, color: C.right });
  w.gap(18);
  w.text(t("pdfTitle"), { size: 22, font: w.f.bold, lead: 30 });
  if (o.name.trim()) w.text(t("pdfName", { name: o.name.trim() }), { size: 11 });
  w.gap(4);
  if (m.days) w.text(t("pdfPeriod", { from: day(m.days.from), to: day(m.days.to) }), { size: 10 });
  w.text(t("pdfCounts", { scans: m.scans, days: m.scanDays, devices: m.devices }), { size: 10 });
  if (compare && m.compare) w.text(t("pdfCompare", { milestone: compare, date: day(m.compare.date) }), { size: 10 });
  w.text(t("pdfMade", { date: day(o.today), version: o.appVersion, algo: ALGORITHM_VERSION }), { size: 8.5, color: C.sub });
  w.gap(8);
  w.rule();
}

type Num = (v: number, d: number) => string;

function setTables(w: Writer, t: Translator["t"], set: ReportSet, partName: (p: Part) => string, num: Num, size: (v: number) => string, day: (d: string) => string): void {
  w.heading(t(set.label === "all" ? "pdfAll" : set.label === "before" ? "pdfBefore" : "pdfAfter"), 15);
  const from = set.days.from ? day(set.days.from) : "…", to = set.days.to ? day(set.days.to) : "…";
  w.text(t("pdfSetDays", { from, to, scans: set.scans }), { size: 9, color: C.sub });
  w.text(`${t("pdfHzNote")} ${t("pdfSizeNote")}`, { size: 8, color: C.sub });
  // per hand: frequency at the block's left, movement after it, the count last
  const col = { hz: 0, size: 92, n: 190 };
  const block = (hand: HandLabel) => (hand === "right" ? 0 : 1) * 215 + 85;
  for (const table of set.tables) {
    w.need(26 + 14 * 8);
    w.gap(10);
    w.text(t(`pose_${table.pose}` as Key), { size: 10.5, font: w.f.bold });
    // header: hand names, then columns
    w.gap(13);
    for (const hand of HANDS) {
      w.page.drawText(t(hand === "right" ? "rightHand" : "leftHand"), { x: M + block(hand), y: w.y, size: 8, font: w.f.bold, color: HAND_COLOR[hand] });
    }
    w.gap(11);
    w.page.drawText(t("pdfColWhere"), { x: M, y: w.y, size: 7.5, font: w.f.regular, color: C.sub });
    for (const hand of HANDS) {
      w.page.drawText(t("pdfColHz"), { x: M + block(hand) + col.hz, y: w.y, size: 7.5, font: w.f.regular, color: C.sub });
      w.page.drawText(t("pdfColSize"), { x: M + block(hand) + col.size, y: w.y, size: 7.5, font: w.f.regular, color: C.sub });
      w.page.drawText(t("pdfColN"), { x: M + block(hand) + col.n, y: w.y, size: 7.5, font: w.f.regular, color: C.sub });
    }
    w.gap(4);
    w.rule();
    for (const row of table.rows) {
      w.gap(12);
      w.page.drawText(partName(row.part).split(" · ")[0]!, { x: M, y: w.y, size: 8.5, font: w.f.regular, color: C.text });
      for (const hand of HANDS) {
        const s: HandSummary = row.hands[hand];
        const hz = s.hz ? `${num(s.hz.median, 1)} (${num(s.hz.min, 1)}–${num(s.hz.max, 1)})` : "–";
        const mv = s.size ? `${size(s.size.median)} (${size(s.size.low)}–${size(s.size.high)})` : "–";
        w.page.drawText(hz, { x: M + block(hand) + col.hz, y: w.y, size: 8, font: w.f.mono, color: C.text });
        w.page.drawText(mv, { x: M + block(hand) + col.size, y: w.y, size: 8, font: w.f.mono, color: C.text });
        w.page.drawText(String(s.n), { x: M + block(hand) + col.n, y: w.y, size: 8, font: w.f.mono, color: C.text });
      }
      w.gap(4);
      w.rule();
    }
    if (table.leftOut) w.text(t("pdfLeftOut", { n: table.leftOut }), { size: 7.5, color: C.sub });
  }
}

/** The time axis shared by every chart: the period's first to last scan, a day either side. */
function timeSpan(m: ReportModel): [number, number] | null {
  if (!m.days) return null;
  return [Date.parse(`${m.days.from}T00:00:00Z`) - 86_400_000, Date.parse(`${m.days.to}T23:59:59Z`) + 86_400_000];
}

interface Frame {
  x0: number;
  y0: number; // bottom
  w: number;
  h: number;
  tx: (at: number) => number;
}

/** The chart box with its time axis (about five dates) and milestones; returns where to draw. */
function frame(w: Writer, height: number, span: [number, number], marks: { at: number; label: string }[], dateText: (at: number) => string): Frame {
  w.need(height + 24);
  w.gap(6);
  const x0 = M + 40, cw = W - 40, top = w.y, y0 = top - height;
  const tx = (at: number) => x0 + ((at - span[0]) / (span[1] - span[0])) * cw;
  const p = w.page;
  for (let i = 0; i <= 4; i++) {
    const at = span[0] + ((span[1] - span[0]) * i) / 4;
    const x = tx(at);
    p.drawLine({ start: { x, y: y0 }, end: { x, y: top }, thickness: 0.4, color: C.line });
    const label = dateText(at);
    const lw = w.f.mono.widthOfTextAtSize(label, 7);
    p.drawText(label, { x: Math.min(Math.max(x - lw / 2, x0), x0 + cw - lw), y: y0 - 10, size: 7, font: w.f.mono, color: C.sub });
  }
  for (const m of marks) {
    if (m.at < span[0] || m.at > span[1]) continue;
    const x = tx(m.at);
    p.drawLine({ start: { x, y: y0 }, end: { x, y: top }, thickness: 0.7, color: C.sub, dashArray: [2, 2] });
    p.drawText(m.label, { x: x + 2, y: top - 8, size: 6.5, font: w.f.mono, color: C.sub });
  }
  w.y = y0 - 16;
  return { x0, y0, w: cw, h: height, tx };
}

function movementChart(w: Writer, pts: TrendPoint[], marks: { at: number; label: string }[], span: [number, number] | null, fmt: (v: number) => string, dateText: (at: number) => string, empty: string): void {
  if (!span || pts.length === 0) return w.text(empty, { size: 8.5, color: C.sub });
  const vals = pts.map((p) => p.sizePct).filter((v) => v > 0);
  if (!vals.length) return w.text(empty, { size: 8.5, color: C.sub });
  const lo = Math.min(...vals) / 1.4, hi = Math.max(...vals) * 1.4;
  const fr = frame(w, 110, span, marks, dateText);
  const ty = (v: number) => fr.y0 + ((Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * fr.h;
  const p = w.page;
  for (const s of logSplits(lo, hi)) {
    const y = ty(s);
    p.drawLine({ start: { x: fr.x0, y }, end: { x: fr.x0 + fr.w, y }, thickness: 0.4, color: C.line });
    const label = `${fmt(s)}%`;
    p.drawText(label, { x: fr.x0 - 4 - w.f.mono.widthOfTextAtSize(label, 7), y: y - 2.5, size: 7, font: w.f.mono, color: C.sub });
  }
  for (const hand of HANDS) {
    const mine = pts.filter((x) => x.hand === hand && x.sizePct > 0);
    const r = usualRange(mine, hand);
    if (!("tooFew" in r)) {
      p.drawRectangle({ x: fr.x0, y: ty(r.low), width: fr.w, height: Math.max(0.5, ty(r.high) - ty(r.low)), color: HAND_COLOR[hand], opacity: 0.1 });
    }
    for (let i = 1; i < mine.length; i++) {
      p.drawLine({ start: { x: fr.tx(mine[i - 1]!.at), y: ty(mine[i - 1]!.sizePct) }, end: { x: fr.tx(mine[i]!.at), y: ty(mine[i]!.sizePct) }, thickness: 1.4, color: HAND_COLOR[hand] });
    }
    for (const x of mine) {
      const hollow = x.uncertain || x.framingDifferent;
      p.drawCircle({ x: fr.tx(x.at), y: ty(x.sizePct), size: 2.2, color: hollow ? C.white : HAND_COLOR[hand], borderColor: HAND_COLOR[hand], borderWidth: hollow ? 0.9 : 0 });
    }
  }
}

function ratingChart(w: Writer, pts: { at: number; v: number }[], marks: { at: number; label: string }[], span: [number, number] | null, dateText: (at: number) => string, empty: string): void {
  if (!span || pts.length === 0) return w.text(empty, { size: 8.5, color: C.sub });
  const fr = frame(w, 70, span, marks, dateText);
  const ty = (v: number) => fr.y0 + (v / 10) * fr.h;
  const p = w.page;
  for (const s of [0, 5, 10]) {
    p.drawLine({ start: { x: fr.x0, y: ty(s) }, end: { x: fr.x0 + fr.w, y: ty(s) }, thickness: 0.4, color: C.line });
    p.drawText(String(s), { x: fr.x0 - 4 - w.f.mono.widthOfTextAtSize(String(s), 7), y: ty(s) - 2.5, size: 7, font: w.f.mono, color: C.sub });
  }
  for (let i = 1; i < pts.length; i++) {
    p.drawLine({ start: { x: fr.tx(pts[i - 1]!.at), y: ty(pts[i - 1]!.v) }, end: { x: fr.tx(pts[i]!.at), y: ty(pts[i]!.v) }, thickness: 1.4, color: C.text });
  }
  for (const x of pts) p.drawCircle({ x: fr.tx(x.at), y: ty(x.v), size: 2, color: C.text });
}
