// Copies the MediaPipe wasm runtime and downloads the hand landmarker model into
// public/mediapipe/ so everything is served from the app's own origin (no CDN at runtime).
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const MODEL_SHA256 = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1";

const root = fileURLToPath(new URL("..", import.meta.url));
const wasmSrc = root + "node_modules/@mediapipe/tasks-vision/wasm";
const outDir = root + "public/mediapipe";
const wasmOut = outDir + "/wasm";
const modelOut = outDir + "/hand_landmarker.task";

function sha256(buf: Uint8Array): string {
  return createHash("sha256").update(buf).digest("hex");
}

async function main(): Promise<void> {
  mkdirSync(wasmOut, { recursive: true });
  cpSync(wasmSrc, wasmOut, { recursive: true });
  console.log("copied wasm to public/mediapipe/wasm");

  if (!existsSync(modelOut)) {
    console.log("downloading hand_landmarker.task");
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`model download failed: HTTP ${res.status}`);
    writeFileSync(modelOut, new Uint8Array(await res.arrayBuffer()));
  }

  const actual = sha256(readFileSync(modelOut));
  if (actual !== MODEL_SHA256) {
    rmSync(modelOut);
    console.error(`hand_landmarker.task SHA-256 mismatch: expected ${MODEL_SHA256}, got ${actual}`);
    process.exit(1);
  }
  console.log("model ok");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
