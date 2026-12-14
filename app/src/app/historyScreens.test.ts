// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HandMetrics } from "../dsp/analyze";
import { FINGERS } from "../dsp/types";
import type { History, Milestone, StepWithResult } from "../store/types";
import { Translator } from "../ui/i18n";
import { milestoneScreen } from "./forms";
import { scanDetail, type HistoryScan } from "./historyModel";
import { historyScreen } from "./historyScreen";
import { scanDetailScreen } from "./scanDetailScreen";

// A camera so fast that resampling loses nothing (gain 1), so the sizes below are the plain ones.
const FAST = 1e9;
const tr = new Translator("en");
const measured = { valid: true, sourceFps: FAST, fingers: Object.fromEntries(FINGERS.map((f) => [f, { tip: { peakHz: 6.04, rmsAmplitude: 0.0283, jitterRms: 0 }, flexion: {} }])) } as unknown as HandMetrics;
const step: StepWithResult = {
  id: "st", scanId: "a", pose: "fingers_up", hand: "right", orientation: "portrait", phoneMoved: false, startedAt: "2026-12-21T08:01:00.000Z", aborted: null, frameCount: 900,
  result: { stepId: "st", algorithmVersion: "x", hands: { right: { result: measured, framing: { size: 0.2, palm: 0.8 } } } },
};
const scan: HistoryScan = {
  id: "a", startedAt: "2026-12-21T08:00:00.000Z", utcOffsetMin: 120, deviceId: "d", rating: 6, comment: "after coffee", lastMedication: null, durationS: 30, pointing: "together",
  skipped: [{ pose: "rest", hand: "left", at: "2026-12-21T08:04:00.000Z" }], appVersion: "dev", steps: [step],
};
const ms: Milestone = { id: "m", date: "2026-12-20", type: "injection", name: "Botox", dose: "50 U", note: "" };
const history: History = { scans: [scan], series: [], milestones: [ms] };
const noop = () => {};
const click = (root: ParentNode, text: string) => [...root.querySelectorAll("button")].find((b) => b.textContent === text)!.click();

afterEach(() => document.body.replaceChildren());

describe("historyScreen", () => {
  const on = { back: noop, newScan: noop, openScan: vi.fn(), milestone: vi.fn(), backup: async () => "saved" as const, graphs: vi.fn(), restore: vi.fn(async () => "From the backup: 2 scans") };

  it("shows each scan with its date, rating, comment and what each pose holds, in words for screen readers", () => {
    const el = historyScreen(tr, history, null, undefined, on);
    const card = el.querySelector(".sm-scan-card")!;
    expect(card.textContent).toContain("Mon 21 Dec · 10:00"); // where it was made: UTC+2
    expect(card.textContent).toContain("after coffee");
    expect([...card.querySelectorAll("[role=img]")].map((x) => x.getAttribute("aria-label"))).toEqual([
      "Fingers up: right hand measured; left hand not recorded",
      "Arm out, palm down: right hand not recorded; left hand not recorded",
      "Fingers pointing: right hand not recorded; left hand not recorded",
      "Rest: right hand not recorded; left hand skipped",
    ]);
    (card as HTMLButtonElement).click();
    expect(on.openScan).toHaveBeenCalledWith("a");
    [...el.querySelectorAll<HTMLButtonElement>(".sm-timeline-row")].find((r) => r.textContent?.includes("Botox"))!.click();
    expect(on.milestone).toHaveBeenCalledWith(ms);
  });

  it("restores a picked backup file and shows the outcome; a notice shows at the top", async () => {
    const el = historyScreen(tr, history, null, "Added 2 scans", on);
    expect(el.querySelector(".sm-card [role=status]")!.textContent).toBe("Added 2 scans");
    const input = el.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File(["{}"], "seismo-backup.json");
    Object.defineProperty(input, "files", { value: [file] });
    input.dispatchEvent(new Event("change"));
    await vi.waitFor(() => expect(el.textContent).toContain("From the backup: 2 scans"));
    expect(on.restore).toHaveBeenCalledWith(file);
  });

  it("opens the graphs", () => {
    const el = historyScreen(tr, history, null, undefined, on);
    [...el.querySelectorAll("button")].find((b) => b.textContent === "Graphs")!.click();
    expect(on.graphs).toHaveBeenCalled();
  });

  it("asks for a first backup, and says when it was saved", async () => {
    const el = historyScreen(tr, history, null, undefined, on);
    expect(el.textContent).toContain("No backup yet");
    expect(el.textContent).toContain("Save a first copy now");
    click(el, "Save");
    await vi.waitFor(() => expect(el.textContent).toContain("Backup saved"));
    expect(el.textContent).toContain("Last backup today");
  });

  it("offers a second tap when the phone wants one before sharing the file, and says nothing failed", async () => {
    const backup = vi.fn<() => Promise<"tap_again" | "saved">>().mockResolvedValueOnce("tap_again").mockResolvedValueOnce("saved");
    const el = historyScreen(tr, history, null, undefined, { ...on, backup });
    click(el, "Save");
    await vi.waitFor(() => expect(el.textContent).toContain("The file is ready: tap Share to save it."));
    expect(el.textContent).not.toContain("could not be saved");
    click(el, "Share");
    await vi.waitFor(() => expect(el.textContent).toContain("Backup saved"));
    expect(backup).toHaveBeenCalledTimes(2);
  });
});

describe("scanDetailScreen", () => {
  it("shows each finger's frequency and movement with units, and the skipped steps", () => {
    const el = scanDetailScreen(tr, scanDetail("a", history)!, { back: noop, saveComment: async () => {}, deleteScan: noop });
    const rows = [...el.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent));
    expect(rows[0]).toEqual(["Thumb", "6.0Hz", "2.8% of hand"]); // the unit is its own span
    expect(rows.map((r) => r[0])).toEqual(["Thumb", "Index", "Middle", "Ring", "Little", "Wrist · whole hand"]);
    expect(el.textContent).not.toContain("partly hidden"); // fingers up shows the thumb well
    expect(el.textContent).toContain("also shows any movement of the phone"); // the wrist row includes phone movement
    expect(el.textContent).toContain("Skipped: Rest (Left hand)");
    expect(el.textContent).toContain("not yet checked against a known size");
    expect(el.textContent).not.toContain("tracking's own noise, so"); // nothing uncertain here
  });

  it("labels a finger uncertain when most of its movement is tracking jitter, and says why", () => {
    const jittery = structuredClone(history);
    const tips = (jittery.scans[0]!.steps[0]!.result!.hands.right!.result as HandMetrics).fingers;
    tips.ring.tip!.jitterRms = 0.025; // 2.83% with 2.5% jitter: mostly jitter
    const el = scanDetailScreen(tr, scanDetail("a", jittery)!, { back: noop, saveComment: async () => {}, deleteScan: noop });
    const rows = [...el.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent));
    expect(rows[3]).toEqual(["Ring · uncertain", "6.0Hz", "≤ 2.8% of hand"]); // at most the size with jitter in
    expect(rows[2]).toEqual(["Middle", "6.0Hz", "2.8% of hand"]); // no jitter here
    expect(el.textContent).toContain("most of it may be the tracking's own noise");
    expect(el.textContent).not.toContain("could not be measured");
  });

  it("says when the tracking noise could not be measured, instead of calling the movement small", () => {
    const slow = structuredClone(history);
    (slow.scans[0]!.steps[0]!.result!.hands.right!.result as HandMetrics).fingers.ring.tip!.jitterRms = null;
    const el = scanDetailScreen(tr, scanDetail("a", slow)!, { back: noop, saveComment: async () => {}, deleteScan: noop });
    expect([...el.querySelectorAll("tbody tr")][3]!.textContent).toBe("Ring · uncertain6.0Hz≤ 2.8% of hand");
    expect(el.textContent).toContain("could not be measured");
    expect(el.textContent).not.toContain("so small");
  });

  it("deletes only after the user confirms", () => {
    const deleteScan = vi.fn();
    const el = scanDetailScreen(tr, scanDetail("a", history)!, { back: noop, saveComment: async () => {}, deleteScan });
    document.body.append(el);
    click(el, "Delete this scan");
    expect(deleteScan).not.toHaveBeenCalled();
    click(document.querySelector(".sm-sheet")!, "Cancel");
    expect(deleteScan).not.toHaveBeenCalled();
    click(el, "Delete this scan");
    click(document.querySelector(".sm-sheet")!, "Delete");
    expect(deleteScan).toHaveBeenCalledOnce();
  });

  it("saves the edited comment, and says so", async () => {
    const saveComment = vi.fn(async () => {});
    const el = scanDetailScreen(tr, scanDetail("a", history)!, { back: noop, saveComment, deleteScan: noop });
    el.querySelector("textarea")!.value = "  slept badly ";
    click(el, "Save comment");
    await vi.waitFor(() => expect(el.textContent).toContain("Saved"));
    expect(saveComment).toHaveBeenCalledWith("slept badly");
  });
});

describe("milestoneScreen", () => {
  it("saves a new milestone, and needs a date", async () => {
    const save = vi.fn(async (_m: Milestone) => {});
    const el = milestoneScreen(tr, null, { back: noop, save, delete: noop });
    const date = el.querySelector<HTMLInputElement>("#ms-date")!;
    date.value = "";
    click(el, "Save");
    expect(el.textContent).toContain("Choose a date.");
    date.value = "2026-12-20";
    el.querySelector<HTMLSelectElement>("#ms-type")!.value = "visit";
    el.querySelector<HTMLInputElement>("#ms-name")!.value = " Dr. A ";
    click(el, "Save");
    await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0]![0]).toMatchObject({ date: "2026-12-20", type: "visit", name: "Dr. A", dose: "", note: "" });
  });

  it("edits a milestone, keeping its id, and deletes it after a confirmation", async () => {
    const save = vi.fn(async () => {});
    const del = vi.fn();
    const el = milestoneScreen(tr, ms, { back: noop, save, delete: del });
    document.body.append(el);
    expect(el.querySelector<HTMLInputElement>("#ms-dose")!.value).toBe("50 U");
    click(el, "Save");
    await vi.waitFor(() => expect(save).toHaveBeenCalledWith(ms));
    click(el, "Delete");
    click(document.querySelector(".sm-sheet")!, "Delete");
    expect(del).toHaveBeenCalledWith("m");
  });
});
