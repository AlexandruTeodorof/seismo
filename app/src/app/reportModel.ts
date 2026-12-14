// What the neurologist's PDF says, worked out from the store's History. Pure: no DOM, no PDF.
import { POSES, type Pose } from "../capture/poses";
import type { HandLabel } from "../capture/types";
import type { History, Milestone } from "../store/types";
import { HANDS, SHOWN_PARTS, type Part } from "./historyModel";
import { periodDays, quantile, scanDay, trendPoints, type Period, type TrendPoint } from "./trendModel";

/** One hand's numbers for a part: frequency median and range, movement median and middle half, from certain points. */
export interface HandSummary {
  n: number; // certain, usually framed recordings counted
  leftOut: number; // uncertain or framed differently: not counted
  hz: { median: number; min: number; max: number } | null;
  size: { median: number; low: number; high: number } | null;
}

export interface PartRow {
  part: Part;
  hands: Record<HandLabel, HandSummary>;
}

export interface PoseTable {
  pose: Pose;
  rows: PartRow[];
  leftOut: number; // recordings (scan and hand) with any value left out, each counted once however many parts it has
}

/** A set of scans: the whole period, or the days before or after a milestone. */
export interface ReportSet {
  label: "all" | "before" | "after";
  days: { from: string | null; to: string | null }; // the days it covers (null: open)
  scans: number;
  tables: PoseTable[];
}

export interface ReportModel {
  days: { from: string; to: string } | null; // the first and last scan day in the period; null: no scans
  scans: number;
  scanDays: number;
  devices: number;
  compare: Milestone | null;
  sets: ReportSet[]; // one ("all"), or two ("before", "after")
  milestones: Milestone[];
  comments: { day: string; text: string }[];
}

export function summarize(points: readonly TrendPoint[], hand: HandLabel): HandSummary {
  const mine = points.filter((p) => p.hand === hand);
  const ok = mine.filter((p) => !p.uncertain && !p.framingDifferent);
  const hz = ok.map((p) => p.hz).sort((a, b) => a - b);
  const size = ok.map((p) => p.sizePct).sort((a, b) => a - b);
  return {
    n: ok.length,
    leftOut: mine.length - ok.length,
    hz: hz.length ? { median: quantile(hz, 0.5), min: hz[0]!, max: hz.at(-1)! } : null,
    size: size.length ? { median: quantile(size, 0.5), low: quantile(size, 0.25), high: quantile(size, 0.75) } : null,
  };
}

function tables(h: History, period: Period, today: string): PoseTable[] {
  return POSES.map((pose) => ({ pose, ...rowsOf(h, pose, period, today) }));
}

function rowsOf(h: History, pose: Pose, period: Period, today: string): { rows: PartRow[]; leftOut: number } {
  const out = new Set<string>();
  const rows = SHOWN_PARTS.map((part) => {
    const pts = trendPoints(h, pose, part, period, today);
    for (const p of pts) if (p.uncertain || p.framingDifferent) out.add(`${p.scanId}|${p.hand}`);
    return { part, hands: Object.fromEntries(HANDS.map((hand) => [hand, summarize(pts, hand)])) as Record<HandLabel, HandSummary> };
  });
  return { rows, leftOut: out.size };
}

const dayBefore = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/**
 * The period's scans, as one set, or split at a milestone: before = the days before it, after = from its day on.
 * A split keeps to the period on both sides.
 */
export function reportModel(h: History, period: Period, compare: Milestone | null, today: string): ReportModel {
  const range = periodDays(period, today);
  const inPeriod = h.scans.filter((s) => {
    const d = scanDay(s);
    return (range.from === null || d >= range.from) && (range.to === null || d <= range.to);
  });
  const days = [...new Set(inPeriod.map(scanDay))].sort();
  const set = (label: ReportSet["label"], from: string | null, to: string | null): ReportSet => {
    const lo = [from, range.from].filter((x): x is string => x !== null).sort().at(-1) ?? null; // the later start
    const hi = [to, range.to].filter((x): x is string => x !== null).sort()[0] ?? null; // the earlier end
    // a milestone outside the period leaves one side empty (its start after its end), never days outside the period
    const empty = lo !== null && hi !== null && lo > hi;
    const p: Period = { from: lo ?? "0000-01-01", to: hi ?? "9999-12-31" };
    const scans = empty ? 0 : inPeriod.filter((s) => (lo === null || scanDay(s) >= lo) && (hi === null || scanDay(s) <= hi)).length;
    return { label, days: { from: lo, to: hi }, scans, tables: tables(empty ? { ...h, scans: [] } : h, p, today) };
  };
  const sets = compare ? [set("before", null, dayBefore(compare.date)), set("after", compare.date, null)] : [set("all", null, null)];
  return {
    days: days.length ? { from: days[0]!, to: days.at(-1)! } : null,
    scans: inPeriod.length,
    scanDays: days.length,
    devices: new Set(inPeriod.map((s) => s.deviceId)).size,
    compare,
    sets,
    milestones: h.milestones.filter((m) => (range.from === null || m.date >= range.from) && (range.to === null || m.date <= range.to)).sort((a, b) => a.date.localeCompare(b.date)),
    comments: inPeriod.filter((s) => s.comment.trim()).map((s) => ({ day: scanDay(s), text: s.comment.trim() })).sort((a, b) => a.day.localeCompare(b.day)),
  };
}
