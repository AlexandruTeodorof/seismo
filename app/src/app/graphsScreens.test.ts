// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { History } from "../store/types";
import { measured, scan, step } from "../test/history";
import { Translator } from "../ui/i18n";
import { DEFAULT_GRAPHS, formatValue, graphsScreen, type GraphState } from "./graphsScreen";
import { reportScreen } from "./reportScreen";

const tr = new Translator("en");
const TODAY = "2026-12-30";
const day = (i: number) => `2026-12-${String(i).padStart(2, "0")}`;
const history: History = {
  scans: Array.from({ length: 6 }, (_, i) => scan(`s${i}`, `${day(20 + i)}T08:00:00.000Z`, [
    step(`s${i}`, "fingers_up", "right", `${day(20 + i)}T08:01:00.000Z`, { right: measured(6, 0.02 + 0.002 * i) }),
    step(`s${i}`, "fingers_up", "left", `${day(20 + i)}T08:02:00.000Z`, { left: measured(5, 0.01) }),
  ])),
  series: [],
  milestones: [{ id: "m", date: "2026-12-22", type: "injection", name: "Botox", dose: "", note: "" }],
};
const fresh = (): GraphState => structuredClone(DEFAULT_GRAPHS);

describe("graphsScreen", () => {
  it("shows the pose and part, the usual range per hand from enough certain scans, and the log-scale note", () => {
    const g = graphsScreen(tr, history, TODAY, fresh(), { back: vi.fn(), report: vi.fn() });
    const text = g.el.textContent!;
    expect(text).toContain("Middle · Fingers up");
    expect(text).toContain("Right hand: usually 2.5% (middle half 2.3% to 2.8%), from 6 scans.");
    expect(text).toContain("Left hand: usually 1.0%");
    expect(text).toContain("log scale");
    expect(g.el.querySelectorAll(".sm-chart")).toHaveLength(2); // movement, rating
    g.destroy();
  });

  it("switches to frequency, another part, and keeps the choices in the state it was given", () => {
    const state = fresh();
    const g = graphsScreen(tr, history, TODAY, state, { back: vi.fn(), report: vi.fn() });
    [...g.el.querySelectorAll("button")].find((b) => b.textContent === "Frequency")!.click();
    const part = g.el.querySelector<HTMLSelectElement>("#g-part")!;
    part.value = "wrist";
    part.dispatchEvent(new Event("change"));
    expect(state).toMatchObject({ measure: "hz", part: "wrist" });
    expect(g.el.textContent).toContain("Right hand: usually 6.0 Hz");
    expect(g.el.textContent).not.toContain("log scale");
  });

  it("says when there are too few scans for a usual range", () => {
    const g = graphsScreen(tr, history, TODAY, { ...fresh(), usual: { preset: "week" }, shown: { from: "2026-12-20", to: "2026-12-21" } }, { back: vi.fn(), report: vi.fn() });
    // the usual range has its own period: the last week (24th to 30th) holds 2 of the 6 scans
    expect(g.el.textContent).toContain("Right hand: not enough scans for a usual range yet (2 of 5 certain scans).");
    const g2 = graphsScreen(tr, history, TODAY, { ...fresh(), usual: { preset: "month" } }, { back: vi.fn(), report: vi.fn() });
    expect(g2.el.textContent).toContain("Right hand: usually");
  });

  it("formats movement and frequency the language's way", () => {
    expect(formatValue(tr, "sizePct", 0.234)).toBe("0.23%");
    expect(formatValue(tr, "sizePct", 2.34)).toBe("2.3%");
    expect(formatValue(new Translator("ro"), "hz", 6.04)).toBe("6,0 Hz");
  });
});

describe("reportScreen", () => {
  const click = (el: HTMLElement, text: string) => [...el.querySelectorAll("button")].find((b) => b.textContent === text)!.click();

  it("makes the PDF with the choices, and says it is saved", async () => {
    const make = vi.fn(async () => "saved" as const);
    const el = reportScreen(tr, history, { period: { preset: "month" }, part: "ring" }, { back: vi.fn(), make });
    const compare = el.querySelector<HTMLSelectElement>("#r-compare")!;
    compare.value = "m";
    el.querySelector<HTMLInputElement>("#r-name")!.value = "Ana";
    click(el, "Make the PDF");
    await vi.waitFor(() => expect(el.textContent).toContain("PDF saved."));
    expect(make).toHaveBeenCalledWith({ period: { preset: "month" }, compareId: "m", part: "ring", name: "Ana" });
  });

  it("asks for a second tap when the phone wants one, and says when it failed", async () => {
    const make = vi.fn<() => Promise<"tap_again" | "failed">>().mockResolvedValueOnce("tap_again").mockResolvedValueOnce("failed");
    const el = reportScreen(tr, history, { period: { preset: "month" }, part: "middle" }, { back: vi.fn(), make });
    click(el, "Make the PDF");
    await vi.waitFor(() => expect(el.textContent).toContain("tap Share"));
    click(el, "Share");
    await vi.waitFor(() => expect(el.textContent).toContain("could not be made"));
  });

  it("waits for both dates, and goes back to Make when an option changes after a Share", async () => {
    const make = vi.fn(async () => "tap_again" as const);
    const el = reportScreen(tr, history, { period: { preset: "month" }, part: "middle" }, { back: vi.fn(), make });
    const btn = () => [...el.querySelectorAll("button")].find((b) => /Make the PDF|Share/.test(b.textContent!)) as HTMLButtonElement;
    click(el, "Make the PDF");
    await vi.waitFor(() => expect(btn().textContent).toBe("Share"));
    const partSel = el.querySelector<HTMLSelectElement>("#r-part")!;
    partSel.value = "ring";
    partSel.dispatchEvent(new Event("input"));
    expect(btn().textContent).toBe("Make the PDF");
    click(el, "Dates");
    expect(btn().disabled).toBe(true);
    expect(el.textContent).toContain("Pick both dates.");
    const [from, to] = el.querySelectorAll<HTMLInputElement>("input[type=date]");
    from!.value = "2026-12-01";
    from!.dispatchEvent(new Event("change"));
    to!.value = "2026-12-10";
    to!.dispatchEvent(new Event("change"));
    expect(btn().disabled).toBe(false);
    btn().click();
    await vi.waitFor(() => expect(make).toHaveBeenLastCalledWith(expect.objectContaining({ period: { from: "2026-12-01", to: "2026-12-10" }, part: "ring" })));
  });

  it("hides the comparison when there are no milestones", () => {
    const el = reportScreen(tr, { ...history, milestones: [] }, { period: { preset: "month" }, part: "middle" }, { back: vi.fn(), make: vi.fn() });
    expect(el.querySelector("#r-compare")).toBeNull();
  });
});
