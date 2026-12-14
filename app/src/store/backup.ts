// The backup file: one JSON file, one record per line, with counts at the end to prove it is whole. Pure: no DOM or database.
import { sessionFromJson, sessionToJson } from "../capture/session";
import { TABLES, type Recording, type Tables } from "./types";

export type Counts = Record<keyof Tables, number>;
export type Backup = { [K in keyof Tables]: Tables[K][] } & { createdAt: string; counts: Counts };

/**
 * Writes a backup piece by piece: start, then every record, then end. A year of scans is far too
 * big for one string, so each piece goes into the file's Blob on its own.
 */
export class BackupWriter {
  private counts = Object.fromEntries(TABLES.map((t) => [t, 0])) as Counts;
  private first = true;

  start(createdAt: string): string {
    const head = JSON.stringify({ format: "seismo-backup", formatVersion: 2, createdAt });
    return `${head.slice(0, -1)},"records":[`;
  }

  record<K extends keyof Tables>(table: K, row: Tables[K]): string {
    const comma = this.first ? "" : ",";
    this.first = false;
    this.counts[table]++;
    return `${comma}\n${JSON.stringify({ table, row: table === "recordings" ? recordingToJson(row as Recording) : row })}`;
  }

  end(): string {
    return `\n],"counts":${JSON.stringify(this.counts)}}\n`;
  }
}

const recordingToJson = (r: Recording) => ({ stepId: r.stepId, session: sessionToJson(r.session) });

/** Reads a backup, or throws unless it is whole: every record there, and every recording readable to its last frame. */
export function parseBackup(text: string): Backup {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("The backup is cut short or damaged.");
  }
  if (raw?.format !== "seismo-backup" || !Array.isArray(raw.records)) throw new Error("This is not a Seismo backup.");
  // Version 1 never left a device: no page saved scans before version 2.
  if (raw.formatVersion !== 2) throw new Error(`This backup is version ${raw.formatVersion}, which this app cannot read.`);

  const out = { createdAt: raw.createdAt, counts: raw.counts, ...Object.fromEntries(TABLES.map((t) => [t, []])) } as unknown as Backup;
  for (const { table, row } of raw.records as { table: keyof Tables; row: any }[]) {
    if (!TABLES.includes(table)) throw new Error(`The backup holds unknown records: ${table}.`);
    (out[table] as unknown[]).push(table === "recordings" ? { stepId: row.stepId, session: sessionFromJson(row.session) } : row);
  }
  checkWhole(out);
  return out;
}

function checkWhole(b: Backup): void {
  for (const t of TABLES) {
    if (b[t].length !== b.counts?.[t]) throw new Error(`The backup should hold ${b.counts?.[t]} ${t}, but holds ${b[t].length}.`);
  }
  for (const t of TABLES) {
    const ids = b[t].map((row) => ("id" in row ? row.id : row.stepId));
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    if (twice !== undefined) throw new Error(`The backup holds ${twice} twice in ${t}.`);
  }
  const steps = new Set(b.steps.map((s) => s.id));
  for (const t of ["recordings", "results"] as const) {
    const stray = b[t].find((row) => !steps.has(row.stepId));
    if (stray) throw new Error(`The backup's ${t} mention an unknown step, ${stray.stepId}.`);
  }
  const scans = new Set(b.scans.map((s) => s.id));
  const recordings = new Map(b.recordings.map((r) => [r.stepId, r.session]));
  for (const step of b.steps) {
    if (!scans.has(step.scanId)) throw new Error(`Step ${step.id} has no scan.`);
    const frames = recordings.get(step.id)?.frames.length;
    if (frames === undefined) throw new Error(`Step ${step.id} has no recording.`);
    if (frames !== step.frameCount) throw new Error(`Step ${step.id} should have ${step.frameCount} frames, but has ${frames}.`);
  }
}
