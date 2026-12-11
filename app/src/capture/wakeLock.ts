/** Keeps the screen awake between hold() and release(), where the browser supports it. */
export interface WakeLock {
  hold(): void;
  release(): void;
}

/** Create one per page: it listens for the page becoming visible again for as long as the page lives. */
export function createWakeLock(): WakeLock {
  let wanted = false;
  let held: WakeLockSentinel | null = null;
  let pending = false;

  function request(): void {
    if (!wanted || held || pending || document.visibilityState !== "visible" || !navigator.wakeLock) return;
    pending = true;
    navigator.wakeLock
      .request("screen")
      .then((lock) => {
        if (!wanted) {
          lock.release().catch(() => {});
          return;
        }
        held = lock;
        // the browser releases it when the page is hidden; visibilitychange re-requests it
        lock.addEventListener("release", () => {
          if (held === lock) held = null;
        });
      })
      .catch(() => {})
      .finally(() => (pending = false));
  }

  document.addEventListener("visibilitychange", request);

  return {
    hold() {
      wanted = true;
      request();
    },
    release() {
      wanted = false;
      const lock = held;
      held = null;
      lock?.release().catch(() => {});
    },
  };
}
