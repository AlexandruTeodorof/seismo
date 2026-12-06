// MediaPipe tasks-vision ships usage logging with no opt-out: every task creates a logger that
// POSTs to Google every 60 s. The app's rule is "no telemetry", so the call is removed at build
// time (and in dev and Vitest); the CSP's connect-src 'self' blocks it as a backstop.
import type { Plugin } from "vite";

const URL_LITERAL = /"https:\/\/odml\.pa\.googleapis\.com\/v1\/log"/g;
// `<obj>.send({url:"<logging url>"`: the logger's network call. Minified names vary, the URL doesn't.
const SEND_CALL = /[\w$]+(?:\.[\w$]+)*\.send\(\{url:"https:\/\/odml\.pa\.googleapis\.com\/v1\/log"/g;
const BUNDLE_ID = /[\\/]@mediapipe[\\/]tasks-vision[\\/]vision_bundle\.(?:mjs|js|cjs)(?:\?|$)/;

/**
 * Turns the logger's `x.send({url: LOG_URL, ...}, onOk, onErr)` into a call of a no-op that only
 * runs onOk, and drops the URL. Throws unless the call is found exactly once, so a MediaPipe
 * upgrade cannot silently bring the logging back.
 */
export function stripMediapipeTelemetry(code: string): string {
  const urls = code.match(URL_LITERAL)?.length ?? 0;
  const sends = code.match(SEND_CALL)?.length ?? 0;
  if (urls !== 1 || sends !== 1) {
    throw new Error(
      `no-mediapipe-telemetry: expected the MediaPipe logging call exactly once, found ${sends} send call(s) and ${urls} URL(s). ` +
        "MediaPipe was probably upgraded: update scripts/vite-no-mediapipe-telemetry.ts before building.",
    );
  }
  const out = code.replace(SEND_CALL, '((_req,ok)=>{ok()})({url:""');
  if (out.includes("odml.pa.googleapis")) throw new Error("no-mediapipe-telemetry: logging URL still present after patching");
  return out;
}

export default function noMediapipeTelemetry(): Plugin {
  return {
    name: "no-mediapipe-telemetry",
    enforce: "pre",
    transform(code, id) {
      if (!BUNDLE_ID.test(id)) return null;
      return { code: stripMediapipeTelemetry(code), map: null };
    },
  };
}
