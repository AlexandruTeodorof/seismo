import { describe, expect, it } from "vitest";
import noMediapipeTelemetry, { stripMediapipeTelemetry } from "./vite-no-mediapipe-telemetry";

// Shape of the logger's flush in tasks-vision 1.3.0 (minified names vary by version).
const FIXTURE =
  'flush(t,e){var r=this.i;this.i=[],this.o.send({url:"https://odml.pa.googleapis.com/v1/log",ab:"POST",ka:1e4,body:r,' +
  'Za:{"Content-Type":"application/x-protobuf","x-goog-api-key":this.l},withCredentials:!1},()=>{t?.()},t=>{e?.("net-send-failed",t)})}';

describe("stripMediapipeTelemetry", () => {
  it("removes the logging URL and turns the send into a no-op that reports success", () => {
    const out = stripMediapipeTelemetry(FIXTURE);
    expect(out).not.toContain("googleapis");
    expect(out).not.toContain(".send(");
    // the patched flush must still call its success callback and never the network
    let sent = false;
    let ok = false;
    const flush = new Function("t", "e", out.replace(/^flush\(t,e\)\{/, "").replace(/\}$/, "")) as (
      t: () => void,
      e: () => void,
    ) => void;
    flush.call({ i: [], l: "k", o: { send: () => (sent = true) } }, () => (ok = true), () => {});
    expect(sent).toBe(false);
    expect(ok).toBe(true);
  });

  it("throws when the anchor is missing (a MediaPipe upgrade changed the logger)", () => {
    expect(() => stripMediapipeTelemetry("export const x = 1;")).toThrow(/telemetry/);
  });

  it("throws when the anchor occurs more than once", () => {
    expect(() => stripMediapipeTelemetry(FIXTURE + FIXTURE)).toThrow(/telemetry/);
  });

  it("only transforms tasks-vision modules", () => {
    const p = noMediapipeTelemetry();
    const transform = p.transform as (code: string, id: string) => { code: string } | null;
    expect(transform("const a = 1;", "/x/src/main.ts")).toBeNull();
    expect(transform(FIXTURE, "/x/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs")!.code).not.toContain("googleapis");
    expect(() => transform("const a = 1;", "/x/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs")).toThrow();
  });
});
