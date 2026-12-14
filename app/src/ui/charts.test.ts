// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { periodPicker } from "./components";
import { alignLines, logSplits, trendChart, type ChartLine } from "./trendChart";

const line = (key: ChartLine["key"], pts: [number, number, boolean?][]): ChartLine => ({
  key, label: key[0]!.toUpperCase(), points: pts.map(([at, value, hollow]) => ({ at, value, hollow: hollow ?? false })),
});

describe("alignLines", () => {
  it("puts both hands on one list of times, with null where a hand has no point", () => {
    const a = alignLines([line("right", [[30, 2], [10, 1, true]]), line("left", [[20, 5], [30, 6]])]);
    expect(a.xs).toEqual([10, 20, 30]);
    expect(a.ys).toEqual([[1, null, 2], [null, 5, 6]]);
    expect(a.hollow).toEqual([[true, false, false], [false, false, false]]);
  });
});

describe("logSplits", () => {
  it("labels 1, 2 and 5 of each power of ten in range", () => {
    expect(logSplits(0.15, 12)).toEqual([0.2, 0.5, 1, 2, 5, 10]);
    expect(logSplits(1, 1)).toEqual([1]);
  });
});

describe("trendChart", () => {
  const base = { ariaLabel: "Movement", marks: [], log: true, format: (v: number) => `${v}%`, dateLabel: String, dayTick: String, emptyText: "No scans in this period", hint: "Touch the chart" };

  it("says so when there is nothing to draw", () => {
    const c = trendChart({ ...base, lines: [line("right", []), line("left", [])] });
    expect(c.el.textContent).toContain("No scans in this period");
    expect(c.el.getAttribute("aria-label")).toBe("Movement");
  });

  it("waits for a width before drawing, and shows the hint", () => {
    const c = trendChart({ ...base, lines: [line("right", [[1, 2]])] });
    expect(c.el.querySelector(".sm-chart-readout")!.textContent).toBe("Touch the chart");
    c.destroy();
  });
});

describe("periodPicker", () => {
  const texts = { week: "Week", month: "Month", year: "Year", all: "All", dates: "Dates" };
  it("reports a preset at once; dates as pending, with a hint, until both are set", () => {
    const onChange = vi.fn();
    const p = periodPicker({ id: "p", label: "Shown", texts, fromLabel: "From", toLabel: "To", bothDates: "Pick both dates.", value: "month", onChange });
    const dates = p.el.querySelector<HTMLElement>(".sm-period-dates")!;
    expect(dates.hidden).toBe(true);
    const btn = (t: string) => [...p.el.querySelectorAll("button")].find((b) => b.textContent === t)!;
    btn("Week").click();
    expect(onChange).toHaveBeenLastCalledWith("week");
    btn("Dates").click();
    expect(dates.hidden).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith("dates", undefined); // no dates yet: no period
    const hint = [...p.el.querySelectorAll("p")].find((x) => x.textContent === "Pick both dates.")!;
    expect(hint.hidden).toBe(false);
    const [from, to] = p.el.querySelectorAll<HTMLInputElement>("input");
    from!.value = "2026-12-01";
    from!.dispatchEvent(new Event("change"));
    to!.value = "2026-12-20";
    to!.dispatchEvent(new Event("change"));
    expect(onChange).toHaveBeenLastCalledWith("dates", { from: "2026-12-01", to: "2026-12-20" });
    expect(hint.hidden).toBe(true);
  });
});
