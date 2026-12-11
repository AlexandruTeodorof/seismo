import { afterEach, describe, expect, it, vi } from "vitest";
import { createWakeLock } from "./wakeLock";

afterEach(() => vi.unstubAllGlobals());

const flush = () => new Promise((r) => setTimeout(r, 0));

function setup() {
  const locks: { release: ReturnType<typeof vi.fn>; free: () => void }[] = [];
  let onVisible = () => {};
  const doc = {
    visibilityState: "visible",
    addEventListener: (_: string, f: () => void) => (onVisible = f),
  };
  const request = vi.fn(async () => {
    let free = () => {};
    const lock = { release: vi.fn(async () => free()), addEventListener: (_: string, f: () => void) => (free = f) };
    locks.push({ release: lock.release, free: () => free() });
    return lock;
  });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("navigator", { wakeLock: { request } });
  return { doc, locks, request, wake: createWakeLock(), becomeVisible: () => onVisible() };
}

describe("wake lock", () => {
  it("holds and releases the screen", async () => {
    const { locks, wake } = setup();
    wake.hold();
    await flush();
    wake.release();
    expect(locks).toHaveLength(1);
    expect(locks[0]!.release).toHaveBeenCalledTimes(1);
  });

  it("lets go of a lock granted after release", async () => {
    const { locks, wake } = setup();
    wake.hold();
    wake.release();
    await flush();
    expect(locks[0]!.release).toHaveBeenCalledTimes(1);
  });

  it("asks again when the page becomes visible, only while held", async () => {
    const { doc, locks, request, wake, becomeVisible } = setup();
    wake.hold();
    await flush();
    locks[0]!.free(); // the browser releases it when the page is hidden
    doc.visibilityState = "hidden";
    becomeVisible();
    expect(request).toHaveBeenCalledTimes(1);
    doc.visibilityState = "visible";
    becomeVisible();
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
    wake.release();
    becomeVisible();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does nothing where wake lock is unavailable", () => {
    setup();
    vi.stubGlobal("navigator", {});
    expect(() => createWakeLock().hold()).not.toThrow();
  });
});
