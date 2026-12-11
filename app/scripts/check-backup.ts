// Checks on the computer that a backup from the phone is whole: npx tsx scripts/check-backup.ts <file>
// Keep the file in notes/ (never in git).
import { readFileSync } from "node:fs";
import { parseBackup } from "../src/store/backup";

const file = process.argv[2];
if (!file) {
  console.error("usage: npx tsx scripts/check-backup.ts <backup file>");
  process.exit(2);
}
try {
  const b = parseBackup(readFileSync(file, "utf8"));
  console.log(`Backup made ${b.createdAt}: ${b.scans.length} scans, ${b.milestones.length} milestones, ${b.series.length} series.`);
  for (const scan of [...b.scans].sort((x, y) => x.startedAt.localeCompare(y.startedAt))) {
    const local = new Date(Date.parse(scan.startedAt) + scan.utcOffsetMin * 60_000).toISOString().slice(0, 16).replace("T", " ");
    const steps = b.steps.filter((s) => s.scanId === scan.id).sort((x, y) => x.startedAt.localeCompare(y.startedAt));
    console.log(`  ${local}  ${steps.map((s) => `${s.hand}: ${s.frameCount} frames${s.aborted ? ` (${s.aborted})` : ""}`).join(", ") || "no recording"}`);
  }
  console.log("OK: the backup is whole.");
} catch (e) {
  console.error(`NOT OK: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
