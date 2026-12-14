import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionAnalysis } from "../capture/analyzeSession";
import type { HandMetrics } from "../dsp/analyze";
import { Store } from "../store/store";
import { about, testSession } from "../test/session";
import { tidyUp } from "./tidyUp";

const measured = { valid: true } as unknown as HandMetrics;
const analysis: SessionAnalysis = { left: null, right: measured, aborted: null, framing: { left: null, right: { size: 0.2, palm: 0.8 } } };

let store: Store;
let n = 0;
beforeEach(() => (store = new Store(`tidy-${n++}`)));
afterEach(() => store.close());

async function twoPending() {
  const scan = await store.startScan({ rating: 4, comment: "", lastMedication: null, durationS: 30, pointing: "together" });
  await store.saveStep(scan.id, about("right"), testSession());
  await store.saveStep(scan.id, about("right"), testSession());
}

describe("tidyUp", () => {
  it("analyses every recording that never was, and saves the hands it asked for", async () => {
    await twoPending();
    const analyse = vi.fn(async () => analysis);
    await tidyUp({ store, analyse, openScans: async () => new Set(), scanning: () => false });
    expect(analyse).toHaveBeenCalledTimes(2);
    expect(await store.stepsToAnalyse()).toEqual([]);
    const steps = (await store.history()).scans[0]!.steps;
    expect(steps.map((s) => Object.keys(s.result!.hands))).toEqual([["right"], ["right"]]);
  });

  it("stops while a scan is running, so its own recordings are analysed first", async () => {
    await twoPending();
    let scanning = false;
    const analyse = vi.fn(async () => {
      scanning = true; // the user starts a scan during the first analysis
      return analysis;
    });
    await tidyUp({ store, analyse, openScans: async () => new Set(), scanning: () => scanning });
    expect(analyse).toHaveBeenCalledOnce();
    expect(await store.stepsToAnalyse()).toHaveLength(1); // the rest waits for the next opening
  });

  it("discards nothing when it cannot tell which scans are open in other tabs", async () => {
    await store.startScan({ rating: 4, comment: "", lastMedication: null, durationS: 30, pointing: "together" }, new Date("2026-01-01T00:00:00Z"));
    await tidyUp({ store, analyse: vi.fn(), openScans: async () => null, scanning: () => false });
    expect((await store.history()).scans).toHaveLength(1);
    await tidyUp({ store, analyse: vi.fn(), openScans: async () => new Set(), scanning: () => false });
    expect((await store.history()).scans).toHaveLength(0);
  });
});
