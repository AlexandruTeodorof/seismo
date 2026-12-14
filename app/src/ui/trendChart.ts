// A trend chart (uPlot, bundled): values over dates for the right and left hands (or one line, the rating), with a
// usual-range band per line, milestones as dashed vertical lines, and hollow points for values that are unsure.
// Brand chart style: lines 2 px, round joins, grid in Line, axis text in JetBrains Mono, right mint, left ice.
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { h } from "./dom";
import { logSplits } from "./scales";

export { logSplits };

export interface ChartPoint {
  at: number; // ms since 1970
  value: number;
  hollow: boolean; // unsure (uncertain, or framed differently): drawn as a ring
}

export interface ChartLine {
  key: "right" | "left" | "rating";
  label: string; // "R", "L", or a word, for the readout
  points: ChartPoint[];
  band?: { low: number; high: number; median: number } | null; // the usual range
}

export interface ChartMark {
  at: number;
  label: string;
}

export interface TrendChartOptions {
  ariaLabel: string;
  lines: ChartLine[];
  marks: ChartMark[];
  log: boolean; // movement: log scale (a halving looks the same at any size)
  yRange?: [number, number]; // fixed range (the rating: 0 to 10)
  height?: number;
  format: (v: number) => string; // axis and readout values, with the unit
  dateLabel: (at: number) => string; // the readout: "Wed 23 Dec"
  dayTick: (at: number) => string; // under the axis: "23 Dec"
  emptyText: string;
  hint: string; // the readout before a point is touched
}

export interface Aligned {
  xs: number[]; // ms, every point's time once, ascending
  ys: (number | null)[][]; // per line, the value at each x or null
  hollow: boolean[][];
}

/** Puts every line on one shared list of times (uPlot needs that); a line without a point at a time gets null. */
export function alignLines(lines: readonly ChartLine[]): Aligned {
  const xs = [...new Set(lines.flatMap((l) => l.points.map((p) => p.at)))].sort((a, b) => a - b);
  const index = new Map(xs.map((x, i) => [x, i]));
  const ys = lines.map(() => xs.map((): number | null => null));
  const hollow = lines.map(() => xs.map(() => false));
  lines.forEach((l, li) =>
    l.points.forEach((p) => {
      const i = index.get(p.at)!;
      ys[li]![i] = p.value;
      hollow[li]![i] = p.hollow;
    }),
  );
  return { xs, ys, hollow };
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const DAY_S = 86_400;

export function trendChart(o: TrendChartOptions): { el: HTMLElement; destroy(): void } {
  const height = o.height ?? 220;
  const data = alignLines(o.lines);
  const readout = h("p", { class: "sm-chart-readout", "aria-live": "polite" }, o.hint);
  const plot = h("div", { class: "sm-chart-plot", style: `height:${height}px` });
  const el = h("figure", { class: "sm-chart", role: "img", "aria-label": o.ariaLabel }, plot, readout);
  if (data.xs.length === 0) {
    plot.append(h("p", { class: "sm-chart-empty" }, o.emptyText));
    return { el, destroy() {} };
  }

  let u: uPlot | null = null;
  const build = (width: number) => {
    const color: Record<ChartLine["key"], string> = { right: css("--sm-right"), left: css("--sm-left"), rating: css("--sm-text") };
    const grid = css("--sm-border"), mute = css("--sm-text-2"), card = css("--sm-card");
    const font = `11px ${css("--sm-font-mono") || "monospace"}`;
    const px = uPlot.pxRatio;
    const lineColors = o.lines.map((l) => color[l.key]);

    const bands = (p: uPlot) => {
      const ctx = p.ctx;
      const { left, width: w } = p.bbox;
      o.lines.forEach((l, li) => {
        if (!l.band) return;
        const top = p.valToPos(l.band.high, "y", true), bottom = p.valToPos(l.band.low, "y", true);
        ctx.save();
        ctx.fillStyle = lineColors[li]!;
        ctx.globalAlpha = 0.12;
        ctx.fillRect(left, top, w, Math.max(1, bottom - top));
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = lineColors[li]!;
        ctx.lineWidth = px;
        ctx.setLineDash([4 * px, 4 * px]);
        const m = p.valToPos(l.band.median, "y", true);
        ctx.beginPath();
        ctx.moveTo(left, m);
        ctx.lineTo(left + w, m);
        ctx.stroke();
        ctx.restore();
      });
    };

    const marksAndPoints = (p: uPlot) => {
      const ctx = p.ctx;
      const { top, height: hgt } = p.bbox;
      ctx.save();
      ctx.font = `${10 * px}px ${css("--sm-font-mono") || "monospace"}`;
      for (const m of o.marks) {
        const x = p.valToPos(m.at / 1000, "x", true);
        if (x < p.bbox.left || x > p.bbox.left + p.bbox.width) continue;
        ctx.strokeStyle = mute;
        ctx.lineWidth = px;
        ctx.setLineDash([3 * px, 3 * px]);
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + hgt);
        ctx.stroke();
        ctx.fillStyle = mute;
        ctx.fillText(m.label, x + 3 * px, top + 10 * px);
      }
      ctx.setLineDash([]);
      data.ys.forEach((ys, li) =>
        ys.forEach((v, i) => {
          if (v === null || (o.log && !(v > 0))) return;
          const x = p.valToPos(data.xs[i]! / 1000, "x", true), y = p.valToPos(v, "y", true);
          ctx.beginPath();
          ctx.arc(x, y, 3.5 * px, 0, 2 * Math.PI);
          if (data.hollow[li]![i]) {
            ctx.fillStyle = card;
            ctx.fill();
            ctx.lineWidth = 1.5 * px;
            ctx.strokeStyle = lineColors[li]!;
            ctx.stroke();
          } else {
            ctx.fillStyle = lineColors[li]!;
            ctx.fill();
          }
        }),
      );
      ctx.restore();
    };

    const showReadout = (p: uPlot) => {
      const i = p.cursor.idx;
      if (i === null || i === undefined) return void (readout.textContent = o.hint);
      const parts = o.lines.map((l, li) => {
        const v = data.ys[li]![i] ?? null;
        return v === null ? null : `${l.label} ${o.format(v)}${data.hollow[li]![i] ? " ?" : ""}`;
      });
      readout.textContent = [o.dateLabel(data.xs[i]!), ...parts.filter(Boolean)].join(" · ");
    };

    const opts: uPlot.Options = {
      width,
      height,
      legend: { show: false },
      cursor: { drag: { x: false, y: false }, points: { show: false }, y: false },
      scales: {
        x: {
          time: true,
          // one scan, or all on one day: a day either side, so the point is not at the edge
          range: (_p, min, max) => (max - min < DAY_S ? [min - DAY_S, max + DAY_S] : [min, max]),
        },
        // log: the data's own span with a margin (not whole powers of ten, which squash a small change)
        y: o.yRange ? { range: () => o.yRange! } : o.log ? { distr: 3, log: 10, range: (_p, min, max) => [min / 1.4, max * 1.4] as uPlot.Range.MinMax } : {},
      },
      axes: [
        { stroke: mute, font, grid: { stroke: grid, width: 1 }, ticks: { stroke: grid, width: 1 }, values: (_p, vals) => vals.map((s) => (s === null ? "" : o.dayTick(s * 1000))) },
        {
          stroke: mute, font, size: 56, grid: { stroke: grid, width: 1 }, ticks: { stroke: grid, width: 1 },
          splits: o.log ? (p) => logSplits(p.scales.y!.min!, p.scales.y!.max!) : undefined,
          filter: o.log ? (_p, splits) => splits : undefined, // uPlot's own log filter keeps only 1, 10, 100
          values: (_p, vals) => vals.map((v) => (v === null ? "" : o.format(v))),
        },
      ],
      series: [{}, ...o.lines.map((l, li) => ({ label: l.label, stroke: lineColors[li], width: 2, spanGaps: true, points: { show: false } }))],
      hooks: { drawClear: [bands], draw: [marksAndPoints], setCursor: [showReadout] },
    };
    const values = data.ys.map((ys) => (o.log ? ys.map((v) => (v !== null && v > 0 ? v : null)) : ys));
    u = new uPlot(opts, [data.xs.map((x) => x / 1000), ...values] as uPlot.AlignedData, plot);
  };

  // made once it has a width; follows the width after
  const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
    const w = plot.clientWidth;
    if (w <= 0) return;
    if (u) u.setSize({ width: w, height });
    else build(w);
  });
  ro?.observe(plot);
  return {
    el,
    destroy() {
      ro?.disconnect();
      u?.destroy();
    },
  };
}
