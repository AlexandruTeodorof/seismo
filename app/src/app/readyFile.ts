// Saving a file (the backup, the PDF): through the phone's share sheet when it can take a file, else as a download.
import type { Store } from "../store/store";
import type { BackupOutcome } from "./historyScreen";

/** How long a built but unshared file is kept: an older one may lack newer scans. */
export const READY_FOR_MS = 60_000;

/** A backup file built but not yet shared, because the phone wanted a fresh tap first (iOS). */
export class ReadyFile {
  private kept: { file: File; at: number } | null = null;

  keep(file: File, now = Date.now()): void {
    this.kept = { file, at: now };
  }

  /** The kept file if it is still fresh; either way, it is no longer kept. */
  take(now = Date.now()): File | null {
    const k = this.kept;
    this.kept = null;
    return k && now - k.at < READY_FOR_MS ? k.file : null;
  }
}

type Sharer = Pick<Navigator, "share"> & { canShare?: Navigator["canShare"] };

/**
 * Saves a file through the phone's share sheet when it can take one, else as a download. Making the file can take long
 * enough that the phone no longer counts the share as the user's tap; then the file is kept, and the next tap shares
 * it straight away. Refused even then, it is downloaded instead.
 */
export async function shareFile(make: () => Promise<File>, ready: ReadyFile, nav: Sharer, download: (file: File) => void): Promise<BackupOutcome> {
  try {
    let file = ready.take();
    const secondTap = file !== null;
    file ??= await make();
    if (nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: file.name });
      } catch (e) {
        const name = (e as { name?: string }).name;
        if (name === "AbortError") return "cancelled"; // the user closed the share sheet
        if (name !== "NotAllowedError") throw e;
        if (!secondTap) {
          ready.keep(file);
          return "tap_again";
        }
        download(file); // refused even on a fresh tap: this browser won't share files
      }
    } else download(file);
    return "saved";
  } catch (e) {
    console.error("saving a file failed", e);
    return "failed";
  }
}

/** The backup file, shared or downloaded (see shareFile); a saved one is counted as a backup. */
export async function shareBackup(
  store: Pick<Store, "exportBackup" | "markBackedUp">,
  ready: ReadyFile,
  nav: Sharer,
  download: (file: File) => void,
): Promise<BackupOutcome> {
  const out = await shareFile(async () => {
    const { blob, fileName } = await store.exportBackup();
    return new File([blob], fileName, { type: "application/json" });
  }, ready, nav, download);
  if (out !== "saved") return out;
  try {
    await store.markBackedUp();
    return "saved";
  } catch (e) {
    console.error("backup failed", e);
    return "failed";
  }
}
