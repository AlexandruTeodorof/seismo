import { describe, expect, it, vi } from "vitest";
import { READY_FOR_MS, ReadyFile, shareBackup } from "./readyFile";

describe("ReadyFile", () => {
  const file = new File(["{}"], "seismo-backup.json");

  it("gives the kept file back once, while it is fresh", () => {
    const r = new ReadyFile();
    r.keep(file, 1000);
    expect(r.take(1000 + READY_FOR_MS - 1)).toBe(file);
    expect(r.take(1000 + READY_FOR_MS - 1)).toBeNull();
  });

  it("drops a file kept too long, which may lack newer scans", () => {
    const r = new ReadyFile();
    r.keep(file, 1000);
    expect(r.take(1000 + READY_FOR_MS)).toBeNull();
  });
});

describe("shareBackup", () => {
  const refused = () => Object.assign(new Error("no"), { name: "NotAllowedError" });
  const setup = (share: () => Promise<void>) => {
    const store = { exportBackup: vi.fn(async () => ({ blob: new Blob(["{}"]), fileName: "b.json" })), markBackedUp: vi.fn(async () => {}) };
    const download = vi.fn();
    return { store, download, nav: { canShare: () => true, share: vi.fn(share) }, ready: new ReadyFile() };
  };

  it("shares, and counts the backup as saved", async () => {
    const x = setup(async () => {});
    expect(await shareBackup(x.store, x.ready, x.nav, x.download)).toBe("saved");
    expect(x.store.markBackedUp).toHaveBeenCalledOnce();
  });

  it("asks for a second tap when the phone refuses the first, sharing the same file without building it again", async () => {
    const x = setup(async () => {});
    x.nav.share.mockRejectedValueOnce(refused());
    expect(await shareBackup(x.store, x.ready, x.nav, x.download)).toBe("tap_again");
    expect(x.store.markBackedUp).not.toHaveBeenCalled();
    expect(await shareBackup(x.store, x.ready, x.nav, x.download)).toBe("saved");
    expect(x.store.exportBackup).toHaveBeenCalledOnce();
  });

  it("downloads the file when sharing is refused even on the second tap, instead of asking forever", async () => {
    const x = setup(async () => {
      throw refused();
    });
    expect(await shareBackup(x.store, x.ready, x.nav, x.download)).toBe("tap_again");
    expect(await shareBackup(x.store, x.ready, x.nav, x.download)).toBe("saved");
    expect(x.download).toHaveBeenCalledOnce();
  });

  it("does not count a closed share sheet as a backup", async () => {
    const x = setup(async () => {
      throw Object.assign(new Error("closed"), { name: "AbortError" });
    });
    expect(await shareBackup(x.store, x.ready, x.nav, x.download)).toBe("cancelled");
    expect(x.store.markBackedUp).not.toHaveBeenCalled();
  });
});
