import { analyzeSession } from "./analyzeSession";
import type { Session } from "./session";

const ctx = self as unknown as { onmessage: ((e: MessageEvent<{ session: Session }>) => void) | null; postMessage(m: unknown): void };
ctx.onmessage = (e) => {
  try {
    ctx.postMessage({ result: analyzeSession(e.data.session) });
  } catch (err) {
    ctx.postMessage({ error: String(err) });
  }
};
