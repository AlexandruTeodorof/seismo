// Reading a backup back, one line at a time: a year of recordings is far too big to read into one string. The file is
// what BackupWriter makes: a head line, one record per line, then the counts. Pure: no DOM or database.
import { sessionFromJson } from "../capture/session";
import type { Counts } from "./backup";
import { TABLES, type Tables } from "./types";

export type AnyRecord = { [K in keyof Tables]: { table: K; row: Tables[K] } }[keyof Tables];

/** Each line of a file, as text, without keeping the whole file. */
export async function* lines(file: Blob): AsyncGenerator<string> {
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    rest += value;
    let i: number;
    while ((i = rest.indexOf("\n")) >= 0) {
      yield rest.slice(0, i);
      rest = rest.slice(i + 1);
    }
  }
  if (rest) yield rest;
}

const zero = (): Counts => Object.fromEntries(TABLES.map((t) => [t, 0])) as Counts;
const keyOf = (r: AnyRecord): string => ("id" in r.row ? r.row.id : r.row.stepId);

/**
 * Reads every record of a backup in order, handing each to `each`, and checks it is whole as it goes: the right
 * format, no record twice, every step's scan and every result's or recording's step seen before it, each recording as
 * long as its step says, and the counts at the end. Throws a plain-words error otherwise.
 */
export async function readBackup(file: Blob, each: (r: AnyRecord) => void | Promise<void>): Promise<{ createdAt: string; counts: Counts }> {
  let head: { createdAt: string } | null = null;
  let counts: Counts | null = null;
  const seen = zero();
  const ids = Object.fromEntries(TABLES.map((t) => [t, new Set<string>()])) as Record<keyof Tables, Set<string>>;
  const frames = new Map<string, number>(); // step id -> frame count

  for await (const raw of lines(file)) {
    const line = raw.trim();
    if (!line) continue;
    if (head === null) {
      let h: any;
      try {
        h = JSON.parse(`${line}]}`);
      } catch {
        throw new Error("This is not a Seismo backup.");
      }
      if (h?.format !== "seismo-backup") throw new Error("This is not a Seismo backup.");
      if (h.formatVersion !== 2) throw new Error(`This backup is version ${h.formatVersion}, which this app cannot read.`);
      head = { createdAt: h.createdAt };
      continue;
    }
    if (counts !== null) throw new Error("The backup has text after its end.");
    if (line.startsWith("]")) {
      try {
        counts = JSON.parse(`{${line.slice(2)}`).counts;
      } catch {
        throw new Error("The backup is cut short or damaged.");
      }
      continue;
    }
    let rec: any;
    try {
      rec = JSON.parse(line.endsWith(",") ? line.slice(0, -1) : line);
    } catch {
      throw new Error("The backup is cut short or damaged.");
    }
    const table = rec?.table as keyof Tables;
    if (!TABLES.includes(table)) throw new Error(`The backup holds unknown records: ${table}.`);
    const r = { table, row: table === "recordings" ? { stepId: rec.row.stepId, session: sessionFromJson(rec.row.session) } : rec.row } as AnyRecord;
    const key = keyOf(r);
    if (ids[table].has(key)) throw new Error(`The backup holds ${key} twice in ${table}.`);
    ids[table].add(key);
    if (r.table === "steps") {
      if (!ids.scans.has(r.row.scanId)) throw new Error(`Step ${r.row.id} has no scan.`);
      frames.set(r.row.id, r.row.frameCount);
    }
    if (r.table === "results" || r.table === "recordings") {
      if (!frames.has(r.row.stepId)) throw new Error(`The backup's ${r.table} mention an unknown step, ${r.row.stepId}.`);
    }
    if (r.table === "recordings" && r.row.session.frames.length !== frames.get(r.row.stepId)) {
      throw new Error(`Step ${r.row.stepId} should have ${frames.get(r.row.stepId)} frames, but has ${r.row.session.frames.length}.`);
    }
    seen[table]++;
    await each(r);
  }
  if (head === null || counts === null) throw new Error("The backup is cut short or damaged.");
  for (const t of TABLES) {
    if (seen[t] !== counts[t]) throw new Error(`The backup should hold ${counts[t]} ${t}, but holds ${seen[t]}.`);
  }
  for (const id of frames.keys()) if (!ids.recordings.has(id)) throw new Error(`Step ${id} has no recording.`);
  return { createdAt: head.createdAt, counts };
}
