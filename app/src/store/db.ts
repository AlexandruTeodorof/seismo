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
  }
}
