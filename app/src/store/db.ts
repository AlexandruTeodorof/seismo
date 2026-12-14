// The IndexedDB database. The only file that imports Dexie.
import Dexie, { type Table } from "dexie";
import type { Milestone, Recording, Scan, Series, Step, StepResult } from "./types";

export class SeismoDb extends Dexie {
  declare scans: Table<Scan, string>;
  declare steps: Table<Step, string>;
  declare recordings: Table<Recording, string>;
  declare results: Table<StepResult, string>;
  declare series: Table<Series, string>;
  declare milestones: Table<Milestone, string>;
  /** About this device (its id, the last backup), so left out of backups. */
  declare settings: Table<{ key: string; value: string }, string>;

  constructor(name: string) {
    super(name);
    // Only the key and indexes are listed; other fields can be added without a new version.
    this.version(1).stores({
      scans: "id, startedAt",
      steps: "id, scanId",
      recordings: "stepId",
      results: "stepId",
      series: "id, startedAt",
      milestones: "id, date",
      settings: "key",
    });
    // Version 2 (2026-12-14): four poses, a hand or both, the phone's orientation, skipped steps, and framing per pose.
    // Before it only the lab recorded (fingers up, phone on its side), and no page saved scans.
    this.version(2).upgrade(async (tx) => {
      await tx.table("scans").toCollection().modify((s) => {
        s.pointing ??= "together";
        s.skipped ??= [];
      });
      const hands = new Map<string, string>();
      await tx.table("steps").toCollection().modify((s) => {
        hands.set(s.id, s.hand);
        s.pose ??= "fingers_up";
        s.orientation ??= "landscape";
        s.phoneMoved ??= false;
        delete s.condition;
        delete s.framing;
      });
      await tx.table("results").toCollection().modify((r) => {
        if (!("result" in r)) return;
        r.hands = { [hands.get(r.stepId) ?? "right"]: { result: r.result, framing: null } };
        delete r.result;
      });
      await tx.table("series").toCollection().modify((s) => {
        const ref: Record<string, string> = {};
        for (const hand of ["left", "right"]) if (s.reference?.[hand]) ref[`fingers_up/${hand}/${hand}`] = s.reference[hand];
        s.reference = ref;
      });
    });
  }
}
