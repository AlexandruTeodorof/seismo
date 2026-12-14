import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { about, testSession } from "../test/session";
import { lines, readBackup } from "./restore";
import { Store } from "./store";

const open: Store[] = [];
let name = 0;
const newStore = () => {
  const s = new Store(`restore-${name++}`);
  open.push(s);
  return s;
};
afterEach(() => open.splice(0).forEach((s) => s.close()));

/** A phone with one scan (two recordings, one result) and a milestone; its backup file. */
async function phone() {
  const store = newStore();
  const a = await store.startScan({ rating: 4, comment: "ă ș ț", lastMedication: null, durationS: 30, pointing: "together" });
  const r = await store.saveStep(a.id, about("right"), testSession());
  await store.saveStep(a.id, about("left"), testSession({ aborted: "stalled" }));
  await store.saveResult(r.id, { right: { result: { reason: "low_fps" }, framing: null } });
  await store.putMilestone({ id: "m", date: "2027-01-15", type: "visit", name: "", dose: "", note: "" });
  return { store, file: (await store.exportBackup()).blob };
}

describe("lines", () => {
  it("splits a file into lines without reading it whole, the last line without a newline too", async () => {
    const got: string[] = [];
    for await (const l of lines(new Blob(["a\nbb", "b\n", "\ncc"]))) got.push(l);
    expect(got).toEqual(["a", "bbb", "", "cc"]);
  });
});

describe("restoreBackup", () => {
  it("brings a backup onto an empty phone, recordings included", async () => {
    const { store, file } = await phone();
    const fresh = newStore();
    const out = await fresh.restoreBackup(file);
    expect(out.added).toEqual({ scans: 1, steps: 2, recordings: 2, results: 1, series: 1, milestones: 1 });
    expect(await fresh.history()).toEqual(await store.history());
    const step = (await store.history()).scans[0]!.steps[0]!;
    expect((await fresh.getSession(step.id))!.frames.length).toBe(step.frameCount);
  });

  it("adds only what is missing, and changes nothing already here", async () => {
    const { store, file } = await phone();
    const again = await store.restoreBackup(file);
    expect(again.added).toEqual({ scans: 0, steps: 0, recordings: 0, results: 0, series: 0, milestones: 0 });
    expect(again.kept.scans).toBe(1);
    // a phone with its own milestone of the same id keeps its own
    const other = newStore();
    await other.putMilestone({ id: "m", date: "2027-02-01", type: "other", name: "mine", dose: "", note: "" });
    await other.restoreBackup(file);
    expect((await other.history()).milestones).toEqual([{ id: "m", date: "2027-02-01", type: "other", name: "mine", dose: "", note: "" }]);
  });

  it("writes nothing from a file cut short, and says so", async () => {
    const { file } = await phone();
    const text = await file.text();
    const fresh = newStore();
    const out = await fresh.restoreBackup(new Blob([text.slice(0, text.length - 40)]));
    expect(String(out.error)).toMatch(/cut short|should hold/);
    expect(Object.values(out.added).every((n) => n === 0)).toBe(true);
    expect((await fresh.history()).scans).toEqual([]);
  });

  it("refuses what is not a Seismo backup, or a record that appears twice", async () => {
    const fresh = newStore();
    expect(String((await fresh.restoreBackup(new Blob(['{"hello":1}']))).error)).toContain("This is not a Seismo backup.");
    const { file } = await phone();
    const rows = (await file.text()).split("\n");
    const twice = [rows[0], rows[1], ...rows.slice(1)].join("\n");
    await expect(readBackup(new Blob([twice]), () => {})).rejects.toThrow(/twice/);
  });

  it("says what was added when adding stops part way, and adding the file again finishes it", async () => {
    const { store, file } = await phone();
    const fresh = newStore();
    const recordings = (fresh as unknown as { db: { table(n: string): { add: unknown } } }).db.table("recordings");
    const spy = vi.spyOn(recordings as { add(x: unknown): Promise<unknown> }, "add").mockRejectedValue(new Error("The disk is full"));
    const out = await fresh.restoreBackup(file);
    expect(String(out.error)).toContain("The disk is full");
    expect(out.added).toMatchObject({ scans: 1, steps: 2, recordings: 0 });
    spy.mockRestore();
    const again = await fresh.restoreBackup(file);
    expect(again).toMatchObject({ added: { scans: 0, recordings: 2 } });
    expect(again.error).toBeUndefined();
    expect(await fresh.history()).toEqual(await store.history());
  });
});
