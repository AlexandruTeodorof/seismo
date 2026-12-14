// A scan being made holds a Web Lock named after it, so another tab opening the app knows not to discard it
// (Store.discardAbandoned). The lock goes when the scan ends or the tab closes.
const PREFIX = "seismo-scan-";

/** Holds the scan's lock until the returned function is called. */
export function holdScan(scanId: string): () => void {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  void navigator.locks?.request(PREFIX + scanId, () => held).catch(() => {});
  return release;
}

/** The scans held open by any tab; null when the browser can't tell (then nothing should be discarded). */
export async function openScans(): Promise<Set<string> | null> {
  if (!navigator.locks?.query) return null;
  try {
    const { held = [], pending = [] } = await navigator.locks.query();
    return new Set([...held, ...pending].flatMap((l) => (l.name?.startsWith(PREFIX) ? [l.name.slice(PREFIX.length)] : [])));
  } catch {
    return null;
  }
}
