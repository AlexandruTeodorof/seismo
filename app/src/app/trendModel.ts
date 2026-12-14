// What the graphs show, worked out from the store's History. Pure: no DOM or database.
import type { Pose } from "../capture/poses";
import type { HandLabel } from "../capture/types";
import { recorded } from "../store/marks";
import type { History, Milestone } from "../store/types";
import { fingerNumbers, HANDS, latest, markOf, type HistoryScan } from "./historyModel";
import type { Part } from "./historyModel";

/** A period: one of the presets, counted back from today, or two days (inclusive), as YYYY-MM-DD. */
export type Period = { preset: "week" | "month" | "year" | "all" } | { from: string; to: string };

/** The days a period covers, inclusive; null ends mean open. */
export function periodDays(p: Period, today: string): { from: string | null; to: string | null } {
  if ("from" in p) return p.from <= p.to ? { from: p.from, to: p.to } : { from: p.to, to: p.from };
  if (p.preset === "all") return { from: null, to: null };
  const back = { week: 6, month: 29, year: 364 }[p.preset]; // the last 7, 30 or 365 days, today included
  return { from: addDays(today, -back), to: today };
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const inside = (day: string, r: { from: string | null; to: string | null }) => (r.from === null || day >= r.from) && (r.to === null || day <= r.to);

/** The day a scan was made, where it was made. */
export function scanDay(scan: Pick<HistoryScan, "startedAt" | "utcOffsetMin">): string {
  return new Date(Date.parse(scan.startedAt) + scan.utcOffsetMin * 60_000).toISOString().slice(0, 10);
}

export interface TrendPoint {
  scanId: string;
  at: number; // ms since 1970 (UTC)
  day: string; // the scan's local day
  hand: HandLabel;
  sizePct: number; // movement, % of hand size: jitter out and loss corrected, or the "at most" bound when uncertain
  hz: number;
  uncertain: boolean;
  framingDifferent: boolean;
  deviceId: string;
}

/** One point per scan and hand: the scan's last recording of the pose, when it measured that part. Oldest first. */
export function trendPoints(h: History, pose: Pose, part: Part, period: Period, today: string): TrendPoint[] {
  const all = recorded(h.scans);
  const days = periodDays(period, today);
  const out: TrendPoint[] = [];
  for (const scan of h.scans) {
    const day = scanDay(scan);
    if (!inside(day, days)) continue;
    for (const hand of HANDS) {
      const step = latest(scan.steps, pose, hand);
      const n = step && fingerNumbers(step.result?.hands[hand]?.result, pose)?.find((f) => f.finger === part);
      if (!step || !n || n.sizePct === null || n.hz === null) continue;
      out.push({
        scanId: scan.id,
        at: Date.parse(scan.startedAt),
        day,
        hand,
        sizePct: n.sizePct,
        hz: n.hz,
        uncertain: n.uncertain !== null,
        framingDifferent: markOf(step, hand, scan.deviceId, all) === "framing",
        deviceId: scan.deviceId,
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

export interface RatingPoint {
  scanId: string;
  at: number;
  rating: number;
}

export function ratingPoints(h: History, period: Period, today: string): RatingPoint[] {
  const days = periodDays(period, today);
  return h.scans
    .filter((s) => inside(scanDay(s), days))
    .map((s) => ({ scanId: s.id, at: Date.parse(s.startedAt), rating: s.rating }))
    .sort((a, b) => a.at - b.at);
}

export function milestonesIn(h: History, period: Period, today: string): Milestone[] {
  const days = periodDays(period, today);
  return h.milestones.filter((m) => inside(m.date, days)).sort((a, b) => a.date.localeCompare(b.date));
}

/** At least this many certain scans make a usual range. */
export const MIN_USUAL = 5;

/** The usual range of one hand: the median and the middle half (25th to 75th percentile) of its certain points. */
export type UsualRange =
  | { hand: HandLabel; n: number; median: number; low: number; high: number }
  | { hand: HandLabel; n: number; tooFew: true };

/** Linear-interpolated quantile of sorted values. */
export function quantile(sorted: readonly number[], q: number): number {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (i - lo);
}

/**
 * From the points in the picked period (the ones `trendPoints` gave for it) on one device: only certain ones, framed as
 * usual. The device is the newest point's, as framing and noise differ between phones.
 */
export function usualRange(points: readonly TrendPoint[], hand: HandLabel, value: "sizePct" | "hz" = "sizePct"): UsualRange {
  const mine = points.filter((p) => p.hand === hand);
  const device = mine.at(-1)?.deviceId;
  const v = mine.filter((p) => p.deviceId === device && !p.uncertain && !p.framingDifferent).map((p) => p[value]).sort((a, b) => a - b);
  if (v.length < MIN_USUAL) return { hand, n: v.length, tooFew: true };
  return { hand, n: v.length, median: quantile(v, 0.5), low: quantile(v, 0.25), high: quantile(v, 0.75) };
}
