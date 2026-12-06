# Stage 2 — Camera Tracking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "capture lab" page that opens the front camera, tracks both hands live with MediaPipe Hand Landmarker, shows a landmark overlay and a tracking-quality indicator, measures the real camera and inference rates, records timed steps with spoken cues, analyses them with the Stage 1 core in a Web Worker, and exports the raw landmarks as a file.

**Architecture:** Browser glue (camera, MediaPipe, video-frame loop, canvas drawing) stays thin. All decisions live in pure, unit-tested modules in `app/src/capture/`: frame clock, hand labelling and square units, the per-frame pipeline, the recorder and file format, quality assessment, and the cue schedule. The lab page (`app/index.html` + `app/src/lab/main.ts`) is plain TypeScript and DOM, with no UI framework; Stage 3 chooses the framework when it builds the real screens. MediaPipe runs on the main thread, driven by `requestVideoFrameCallback`; `analyzeHand` runs in a module Web Worker.

**Tech Stack:** Vite 8, Vercel (static hosting, design §9b), TypeScript (strict), Vitest, `@mediapipe/tasks-vision` (HandLandmarker, VIDEO mode). The Web Speech API for cues and the Screen Wake Lock API, both optional.

**Spec:** `docs/superpowers/specs/2026-12-05-tremor-tracker-design.md` (§6.2 setup rules, §8, §9, §9a devices, §10, §11 stage 2, §11b camera choice). Stage 1 contract: `app/src/dsp/landmarks.ts` (`LandmarkFrame`), `app/src/dsp/analyze.ts` (`analyzeHand`). Carried-over issues: `docs/stage1-notes.md`.

## Global Constraints

- The front (user-facing) camera is the default on all devices: `facingMode: "user"`. Request `frameRate: { ideal: 60 }`, `width: { ideal: 1280 }`, `height: { ideal: 720 }`, no audio.
- Store the camera's reported fps (`track.getSettings().frameRate`), the measured camera fps and the measured inference rate. Warn below 25 Hz effective. A step is invalid below 20 Hz or with more than 10% missing frames (that rule is enforced by `analyzeHand`; the quality indicator mirrors it live).
- Timestamps passed to the DSP are **seconds**, taken from the video-frame `mediaTime` and starting at 0 for each recording.
- **Square units:** convert MediaPipe's normalised x by multiplying it by `imageWidth / imageHeight`, using the frame's actual video dimensions. Use x and y only, never z.
- Store raw MediaPipe coordinates (normalised, unmirrored image space) plus the image size, so square units can always be recomputed.
- Mirroring is display-only (CSS `scaleX(-1)` on the video and overlay). Coordinates are never flipped. Hand labels name the **user's own** hand.
- Data never leaves the device: the MediaPipe wasm and the model are served from the app's own origin (`/mediapipe/`), with no CDN at runtime, no telemetry and manual export only.
- No real recordings or exports in git: gitignore `seismo-landmarks-*.json` and `app/public/mediapipe/`.
- `app/src/dsp` stays pure: no DOM, no `node:` imports.
- It must work on every mainstream browser (§9a). `requestVideoFrameCallback` is used when present, with a `requestAnimationFrame` fallback. Speech, wake lock and GPU are progressive enhancements with silent fallbacks.
- Spoken cues come in Romanian and English (§11b): "hold… 3, 2, 1, relax".
- `ALGORITHM_VERSION` is unchanged: no metric changes in this stage.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Wrong left/right label.** MediaPipe assumes mirrored input, but camera frames are not mirrored, so its labels are inverted. The user raising their right hand must see "right". → test in Task 3, plus the on-device check in Task 9.
2. **Portrait or rotated phone.** An iPhone can deliver 720×1280 frames, and rotating mid-recording changes the dimensions. Square units must use the real dimensions, and a size change mid-recording must stop the recording with a clear message rather than mix scales. → test in Task 3 (pipeline) and Task 4 (recorder).
3. **Messy frame clock.** Safari's `mediaTime` behaviour on live camera streams is unverified. Duplicate times must drop the frame; times going backwards must switch to the wall clock without a time jump. → test in Task 2.
4. **Two hands with the same label**, or a hand's label flips for one frame. Keep one hand per label (the higher score), never two. → test in Task 3.
5. **Interrupted recording.** If the camera is denied or missing, the page is hidden (a call or app switch) or a recording goes past the cap, the user gets a plain message. The cut recording is marked aborted and is not analysed as if complete. → tests in Task 4 (cap, aborted flag) and Task 7 (`cameraErrorMessage`).

---

## File Structure

```
app/index.html                     capture lab page
app/vite.config.ts                 Vite config (worker format es, optional basic-ssl for LAN)
app/scripts/fetch-mediapipe.ts     copies wasm + downloads the model into public/mediapipe (gitignored)
app/src/test/fixtures.ts           MOVED from src/dsp/fixtures.ts (test-only, uses node:fs)
app/src/dsp/purity.test.ts         guards dsp purity
app/src/capture/
  types.ts        shared capture types
  clock.ts        FrameClock: video-frame metadata → seconds
  hands.ts        label mapping, dedupe, square units, hand size
  pipeline.ts     per-frame: clock → detect → labelled CapturedFrame
  session.ts      Recorder, serialize/parse, MAX_RECORDING_S
  analyzeSession.ts  Session → per-hand analyzeHand results
  analysis.worker.ts thin worker around analyzeSession
  quality.ts      assessQuality, meanLuma, RateMeter
  cues.ts         cue text RO/EN + schedule
  speech.ts       speechSynthesis wrapper (DOM)
  camera.ts       getUserMedia + cameraErrorMessage (DOM)
  landmarker.ts   MediaPipe wrapper (DOM)
  loop.ts         rVFC / rAF frame loop (DOM)
  overlay.ts      skeleton drawing, mirror/outline modes (DOM)
app/src/lab/main.ts                page wiring
docs/stage2-notes.md               device measurements + decisions
```

---

### Task 1: Toolchain, assets and dsp purity

**Files:**
- Create: `app/vite.config.ts`, `app/index.html` (title "Seismo — capture lab", one `<script type="module" src="/src/lab/main.ts">`), `app/src/lab/main.ts` (placeholder that writes "Seismo capture lab" into `#app`), `app/scripts/fetch-mediapipe.ts`, `app/src/dsp/purity.test.ts`
- Move: `app/src/dsp/fixtures.ts` → `app/src/test/fixtures.ts` (fix its relative fixture path; update the imports in `welch.test.ts`, `coherence.test.ts`, `filter.test.ts`, `spectral.test.ts`)
- Modify: `app/package.json`, `.gitignore`

- [ ] **Step 1: Write the failing purity test** `src/dsp/purity.test.ts`: for every `src/dsp/*.ts` file not ending in `.test.ts`, assert its text does not match `/from\s+["']node:/` and does not match `/\b(document|window|navigator)\./`.
- [ ] **Step 2: Run** `npx vitest run src/dsp/purity.test.ts`. Expected: FAIL, naming `fixtures.ts`.
- [ ] **Step 3: Move `fixtures.ts`** and update the four imports.
- [ ] **Step 4: Run** `npm test`. Expected: all pass (86 + 1).
- [ ] **Step 5: Add the dependencies:** `npm i @mediapipe/tasks-vision` and `npm i -D vite @vitejs/plugin-basic-ssl`. Add the scripts:
  - `"assets": "tsx scripts/fetch-mediapipe.ts"`
  - `"dev": "npm run assets && vite"`
  - `"dev:lan": "npm run assets && vite --host --mode lan"` (basic-ssl is enabled only when `mode === "lan"`, so phones on the LAN get HTTPS for the camera)
  - `"build": "npm run assets && tsc --noEmit && vite build"`
  - `"preview": "vite preview"`

  `vite.config.ts` sets `worker: { format: "es" }`. In `tsconfig.json`, set `"types": ["node", "vite/client"]` so `import.meta.env` typechecks.
- [ ] **Step 6: Write `fetch-mediapipe.ts`.** It copies `node_modules/@mediapipe/tasks-vision/wasm/*` to `public/mediapipe/wasm/`. It then downloads `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` to `public/mediapipe/hand_landmarker.task`, skipping the download if the file exists. It verifies the file's SHA-256 against a constant `MODEL_SHA256` in the script. On the first download, record the hash in the constant and note it in the report. A hash mismatch exits non-zero.
- [ ] **Step 7: Update `.gitignore`.** Add `app/public/mediapipe/`, `seismo-landmarks-*.json` and `app/dist/`.
- [ ] **Step 8: Verify.** Run `npm run build`; expected: it succeeds, and `dist/mediapipe/hand_landmarker.task` exists. Then run `npm test && npm run typecheck`; expected: green.
- [ ] **Step 9: Commit:** `chore(app): vite, mediapipe assets, test-only fixtures loader`.

### Task 2: Frame clock

**Files:** Create `app/src/capture/types.ts`, `app/src/capture/clock.ts`, `app/src/capture/clock.test.ts`

**Interfaces — Produces** (in `types.ts`):
```ts
export type HandLabel = "left" | "right";            // the user's own hand
export type ClockSource = "mediaTime" | "now";
export interface FrameMeta { now: number /* ms, rVFC `now` or performance.now() */; mediaTime?: number /* s */; width: number; height: number }
export interface MpHand { mpLabel: "Left" | "Right"; score: number; xy: Float32Array /* 42: normalised, unmirrored */ }
export interface RawHand { label: HandLabel; score: number; xy: Float32Array }
export interface CapturedFrame { tS: number; hands: RawHand[] }
```
`clock.ts`: `export class FrameClock { next(m: FrameMeta): number | null; get source(): ClockSource; get fellBack(): boolean }`

Rules:
- The first frame picks `"mediaTime"` if `mediaTime` is finite, otherwise `"now"`. It returns 0.
- `tS` is measured from the first frame.
- On the `mediaTime` source:
  - an equal `mediaTime` returns `null` (duplicate frame);
  - a smaller or non-finite one switches permanently to `"now"` and sets `fellBack`;
  - after the switch, `tS = lastTS + (now − lastNow) / 1000`, so time never jumps;
  - after that, any `now` that is not greater than the last one returns `null`.

- [ ] **Step 1: Write the failing tests:**
  - `starts at zero and follows mediaTime`: mediaTime 10.0, 10.0333, 10.0667 gives 0, ≈0.0333, ≈0.0667 (toBeCloseTo 6) with source `"mediaTime"`.
  - `drops a duplicate mediaTime`: the second of two equal values gives `null`.
  - `falls back to now without a jump when mediaTime goes backwards`: frames (mt 5.0, now 1000), (5.1, 1100), (4.0, 1150) give 0, 0.1, 0.15, with `fellBack` true and source `"now"`.
  - `uses now when mediaTime is absent`: now 2000, 2016.7 gives 0, ≈0.0167, with source `"now"`.
- [ ] **Step 2: Run** `npx vitest run src/capture/clock.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `types.ts` and `FrameClock`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(capture): frame clock in seconds from mediaTime`.

### Task 3: Hand labels, square units and the per-frame pipeline

**Files:** Create `app/src/capture/hands.ts`, `hands.test.ts`, `pipeline.ts`, `pipeline.test.ts`

**Interfaces:**
- Consumes: `FrameClock`, and the types from Task 2. `LandmarkFrame` from `../dsp/landmarks`.
- Produces:
  - `userHandLabel(mpLabel: "Left" | "Right", inputMirrored: boolean): HandLabel`. With `inputMirrored=false`, the labels are swapped (`"Left"` gives `"right"`), because MediaPipe assumes a mirrored selfie image.
  - `labelHands(hands: MpHand[], inputMirrored: boolean): RawHand[]`. It keeps at most one hand per label (the higher score) and sorts left before right.
  - `toHandFrames(frames: CapturedFrame[], hand: HandLabel, aspect: number): LandmarkFrame[]`. It returns one frame per captured frame, `xy` in square units (x × aspect, y unchanged), or `null` when that hand is absent.
  - `handSizeFrac(xy: Float32Array, aspect: number): number`. This is the wrist (0) to middle MCP (9) distance in square units, which is a fraction of the image height.
  - `createPipeline(deps: { detect: (tS: number) => MpHand[]; inputMirrored: boolean; onFrame: (f: CapturedFrame) => void; onResize: (w: number, h: number) => void }): { onVideoFrame(m: FrameMeta): void; reset(): void }`.
    - Per frame: `clock.next`; on `null`, return without detecting. Otherwise call `detect(tS)`, then `labelHands`, then `onFrame`.
    - If `width`/`height` differ from the first frame since the last `reset()`, it calls `onResize` once and drops frames until `reset()`.
    - `reset()` clears the clock and the dimensions.

- [ ] **Step 1: Write the failing tests:**
  - `userHandLabel("Left", false) === "right"`, `userHandLabel("Left", true) === "left"`.
  - `labelHands keeps the higher-scoring of two "Left" hands`.
  - `toHandFrames multiplies x by aspect`: one hand with x=0.5, y=0.25, aspect 16/9 gives xy[0] ≈ 0.8889 and xy[1] = 0.25. An absent hand gives `xy: null`. The output length equals the input length.
  - `handSizeFrac`: wrist (0.5, 0.5) and MCP9 (0.5, 0.3) give 0.2.
  - `pipeline drops duplicate clock frames without calling detect`.
  - `pipeline passes tS in seconds to detect and emits labelled frames`.
  - `pipeline stops on resize`: frames at 1280×720, then 720×1280, give `onResize(720, 1280)` once and no further `onFrame` until `reset()`.
- [ ] **Step 2: Run** `npx vitest run src/capture/hands.test.ts src/capture/pipeline.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement both modules.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(capture): user hand labels, square units, frame pipeline`.

### Task 4: Recorder, file format and session analysis in a worker

**Files:** Create `app/src/capture/session.ts`, `session.test.ts`, `analyzeSession.ts`, `analyzeSession.test.ts`, `analysis.worker.ts`, `app/src/test/hand.ts`. Modify `app/src/dsp/analyze.test.ts` and `app/src/dsp/landmarks.test.ts` to use the shared helper.

**Interfaces:**
- Consumes: the Task 2 types, `toHandFrames` (Task 3), `analyzeHand`, `HandMetrics` and `Insufficient` from `../dsp/analyze`, and `ALGORITHM_VERSION`.
- Produces:
```ts
export const MAX_RECORDING_S = 600;            // matches analyzeHand's span limit
export interface SessionMeta {
  format: "seismo-landmarks"; formatVersion: 1; algorithmVersion: string; createdAt: string; // ISO
  source: "camera" | "file"; facingMode: string | null; imageWidth: number; imageHeight: number;
  reportedFps: number | null; measuredCameraFps: number | null; inferenceFps: number | null;
  delegate: "GPU" | "CPU"; clock: ClockSource; viewMode: "mirror" | "outline"; userAgent: string;
  aborted: null | "hidden" | "resized" | "cap" | "stopped_early"; plannedDurationS: number | null;
}
export interface Session { meta: SessionMeta; frames: CapturedFrame[] }
export class Recorder { constructor(meta: SessionMeta); push(f: CapturedFrame): "ok" | "full"; abort(reason: NonNullable<SessionMeta["aborted"]>): void; finish(patch?: Partial<SessionMeta>): Session }
export function serializeSession(s: Session): string;   // xy as number arrays rounded to 5 decimals
export function parseSession(text: string): Session;    // throws Error("not a Seismo landmarks file" | "unsupported format version N")
// analyzeSession.ts
export type HandResult = HandMetrics | Insufficient | null;   // null = hand never seen
export function analyzeSession(s: Session): { left: HandResult; right: HandResult; aborted: SessionMeta["aborted"] };
```
- `push` returns `"full"` and stores nothing once `f.tS > MAX_RECORDING_S`, and sets `aborted = "cap"`.
- `analyzeSession` returns `null` for both hands when `meta.aborted` is not null. An aborted recording is never analysed as complete.
- Worker protocol: the page posts `{ session: Session }` and the worker replies `{ result }` or `{ error: string }`. The page creates it with `new Worker(new URL("./analysis.worker.ts", import.meta.url), { type: "module" })`.

- [ ] **Step 1: Write the failing tests:**
  - `serialize then parse round-trips` (xy equal within 1e-5, meta deep-equal).
  - `parseSession rejects other files` (`"{}"`, and formatVersion 2, each with its message).
  - `push returns full past MAX_RECORDING_S and marks cap`.
  - `analyzeSession finds 5 Hz on a synthetic right hand`: build 20 s of 60 fps frames for MediaPipe label `"Left"` (which is the user's right hand). Use a 21-landmark open hand, with tips oscillating 5 Hz in y with amplitude 0.01 (normalised), imageWidth 1280 and imageHeight 720. Expect `right` to be a `HandMetrics` with the middle tip `peakHz` within ±0.1 of 5, and `left === null`. Reuse an open-hand helper; create `src/test/hand.ts` from the duplicated helpers in `analyze.test.ts`/`landmarks.test.ts` and use it in all three.
  - `analyzeSession refuses an aborted session`.
- [ ] **Step 2: Run** `npx vitest run src/capture/session.test.ts src/capture/analyzeSession.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `session.ts`, `analyzeSession.ts` and the worker. The worker is about 10 lines and has no logic of its own.
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(capture): recorder, landmark file format, worker analysis`.

### Task 5: Quality indicator and rate meters

**Files:** Create `app/src/capture/quality.ts`, `quality.test.ts`

**Interfaces — Produces:**
```ts
export const QUALITY = { windowS: 2, warnFps: 25, minFps: 20, maxMissing: 0.1, minHandFrac: 0.08, minLuma: 70 } as const; // advisory, adjustable
export type QualityIssue = "no_hand" | "low_fps" | "very_low_fps" | "missing" | "hand_small" | "dark";
export interface QualitySample { tS: number; detected: boolean; handFrac: number | null }
export interface Quality { level: "good" | "warn" | "bad"; issues: QualityIssue[]; effectiveFps: number; detectedFraction: number; handFrac: number | null; luma: number | null }
export function assessQuality(samples: QualitySample[], luma: number | null): Quality; // uses only samples within the last windowS s
export function meanLuma(rgba: Uint8ClampedArray): number;   // mean of 0.299R + 0.587G + 0.114B, 0–255
export class RateMeter { tick(tS: number): void; rate(): number }  // events/s over the last 2 s; 0 when fewer than 2 ticks
```
- Level: `bad` if there is any of `no_hand`, `very_low_fps` or `missing`; `warn` if there is any other issue; otherwise `good`.
- `effectiveFps` = (detected − 1) / span of the detected samples. `handFrac` is the median over detected samples.

- [ ] **Step 1: Write the failing tests:**
  - 2 s at 60 fps, all detected, handFrac 0.2, luma 120 gives `good` with no issues.
  - 24 fps gives `warn` with `low_fps`; 15 fps gives `bad` with `very_low_fps`.
  - 20% of the frames undetected gives `bad` with `missing`.
  - handFrac 0.05 gives `hand_small`; luma 40 gives `dark`.
  - No detected samples gives `bad` with `no_hand` and no NaN.
  - `meanLuma` of a pure white 2×2 image is 255, and of pure red it is ≈76.2.
  - `RateMeter` at 30 ticks/s for 3 s gives ≈30 (±0.5).
- [ ] **Step 2: Run** `npx vitest run src/capture/quality.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(capture): live tracking-quality assessment`.

### Task 6: Spoken cues (RO/EN)

**Files:** Create `app/src/capture/cues.ts`, `cues.test.ts`, `speech.ts`

**Interfaces — Produces:**
```ts
export type Lang = "ro" | "en";
export const CUE_TEXT: Record<Lang, { hold: string; three: string; two: string; one: string; relax: string }>;
// en: "Hold", "three", "two", "one", "Relax".  ro: "Nemișcat", "trei", "doi", "unu", "Relaxați".
export function cueSchedule(durationS: number, lang: Lang): { atS: number; text: string }[];
// [{-4, hold}, {-3, three}, {-2, two}, {-1, one}, {durationS, relax}]; recording starts at 0
// speech.ts (DOM):
export function unlockSpeech(): void;            // call inside a tap handler (iOS); speaks an empty utterance
export function speak(text: string, lang: Lang): boolean; // false when speechSynthesis or a voice for the lang is missing
```
`speak` sets `utterance.lang` to `"ro-RO"` or `"en-US"`, and prefers a voice whose `lang` starts with the language code. If there is none, it returns false and the page shows the cue as text only.

- [ ] **Step 1: Write the failing tests:**
  - `cueSchedule(30, "en")` gives exactly the 5 entries above, in order.
  - The Romanian texts equal the constants, and every string in `CUE_TEXT` is non-empty.
- [ ] **Step 2: Run** `npx vitest run src/capture/cues.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `cues.ts` and `speech.ts`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(capture): spoken step cues in Romanian and English`.

### Task 7: Browser glue — camera, landmarker, frame loop, overlay

**Files:** Create `app/src/capture/camera.ts`, `camera.test.ts`, `landmarker.ts`, `loop.ts`, `overlay.ts`

**Interfaces — Produces:**
```ts
// camera.ts
export async function openCamera(video: HTMLVideoElement): Promise<{ stream: MediaStream; settings: MediaTrackSettings }>; // constraints per Global Constraints; video.playsInline = muted = true; awaits play()
export function cameraErrorMessage(err: unknown): string;
// NotAllowedError → "Camera permission was denied. Allow camera access in the browser settings and reload."
// NotFoundError/OverconstrainedError → "No usable front camera was found."
// NotReadableError → "The camera is in use by another app."
// no navigator.mediaDevices (insecure context) → "The camera needs HTTPS. Open the app over https://."
// anything else → "Could not open the camera: <message>"
// landmarker.ts
export interface Landmarker { delegate: "GPU" | "CPU"; detect(source: HTMLVideoElement, tS: number): MpHand[]; close(): void }
export async function createLandmarker(): Promise<Landmarker>;
// loop.ts
export function startFrameLoop(video: HTMLVideoElement, onFrame: (m: FrameMeta) => void): () => void; // returns stop()
// overlay.ts
export function drawOverlay(ctx: CanvasRenderingContext2D, hands: RawHand[], mode: "mirror" | "outline", countdown: string | null): void;
```
- **landmarker.** Use `FilesetResolver.forVisionTasks(import.meta.env.BASE_URL + "mediapipe/wasm")` and `HandLandmarker.createFromOptions` with `{ baseOptions: { modelAssetPath: BASE_URL + "mediapipe/hand_landmarker.task", delegate: "GPU" }, runningMode: "VIDEO", numHands: 2 }`. If creation throws, retry once with `"CPU"`.
  - `detect` calls `detectForVideo(source, ms)`, where `ms = Math.round(tS * 1000)`. It forces ms to be strictly greater than the last ms used (MediaPipe requires increasing timestamps).
  - It maps `result.landmarks[i]` (x, y only) and the handedness category (check the field name in the installed version: `handedness` or `handednesses`) to `MpHand`.
- **loop.** Use `video.requestVideoFrameCallback`, passing `{ now, mediaTime: meta.mediaTime, width: meta.width, height: meta.height }`. Without it, fall back to `requestAnimationFrame`, emitting only when `video.currentTime` changed, with `mediaTime: video.currentTime` and the video's `videoWidth`/`videoHeight`.
- **overlay.**
  - Draw the 21 points and the standard hand connections, with left-hand lines in one colour and right-hand lines in another, scaled to the canvas size.
  - In `"outline"` mode, clear to a plain background first; the video is hidden by the page. Draw `countdown` large in the centre when it isn't null.
  - The canvas is mirrored by CSS with the video, so text must be drawn un-mirrored (`ctx.scale(-1, 1)` around the text).

- [ ] **Step 1: Write the failing test** `camera.test.ts`: `cameraErrorMessage` for each named `DOMException` and for a plain `Error("x")` (the message contains "x").
- [ ] **Step 2: Run** `npx vitest run src/capture/camera.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement all four modules.**
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run build`. Expected: all green.
- [ ] **Step 5: Commit:** `feat(capture): camera, MediaPipe landmarker, frame loop, overlay`.

### Task 8: Capture lab page

**Files:** Modify `app/src/lab/main.ts` and `app/index.html` (minimal inline CSS: the video and canvas stacked, `transform: scaleX(-1)` on both).

**Interfaces — Consumes:** everything from Tasks 2–7.

The page, top to bottom:
1. **Buttons:**
   - "Start camera": calls `unlockSpeech()` in the handler, then `openCamera` and `createLandmarker`, then starts the loop and pipeline.
   - "Open video file (developer)": an `<input type=file accept="video/*">` that plays the file through the same loop, with `source: "file"` and `inputMirrored: false`.
   - View mode: mirror / outline.
   - Cue language: RO / EN.
   - Step duration select (10 / 30 / 60 s, default 30).
   - "Record step", "Stop" and "Export landmarks".
2. **Live status, refreshed every 500 ms:**
   - reported fps, measured camera fps (`RateMeter` on every loop frame), and inference fps (`RateMeter` on frames where detect ran);
   - delegate, clock source and `fellBack`, and the video size;
   - per hand: `Quality.level`, issues and handFrac;
   - luma (drawn into a 64×36 offscreen canvas every 500 ms, then `meanLuma`).
3. **Record step:**
   - Run `cueSchedule`: show and speak each cue at its time, and draw the countdown on the overlay.
   - At 0, `pipeline.reset()` and create a `Recorder`. Request `navigator.wakeLock.request("screen")` and ignore failures.
   - At `durationS`, finish with the measured rates in the meta.
   - "Stop" before the end aborts with `"stopped_early"`. `visibilitychange` to hidden aborts with `"hidden"`. `onResize` aborts with `"resized"`. A `"full"` push stops recording. Each abort shows a one-line reason.
4. **After a recording:** post it to the worker and render a results table per hand: sourceFps, missingFraction, then the wrist and each finger tip with peakHz, regularity and TSI. Show the `Insufficient` reason, or "not seen", when that applies.
5. **"Export landmarks":** download `seismo-landmarks-<createdAt with : replaced by ->.json` via a Blob and an `<a download>`.

- [ ] **Step 1: Implement the page.**
- [ ] **Step 2: Verify on PC.** Run `npm run dev`, open it in Chrome and start the camera.
  - Expected: the overlay tracks both hands.
  - Raising only the right hand shows "right: good".
  - A 10 s recording with a hand held out gives a results table, and export downloads a file that `parseSession` accepts.
  - Record the measured fps values in the task report.
- [ ] **Step 3: Verify the video-file tool** with any short hand video: the same table appears.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run build`. Expected: green.
- [ ] **Step 5: Commit:** `feat(lab): capture lab page`.

### Task 9: Vercel hosting, device measurements and docs (with the founder)

**Files:** Create `app/vercel.json` and `docs/stage2-notes.md`. Modify `CLAUDE.md` and `README.md`.

- [ ] **Step 0a: Create `app/vercel.json`** (design §9b). It sets `"framework": "vite"`, `"buildCommand": "npm run build"` and `"outputDirectory": "dist"`, and applies these headers to `/(.*)`:
  - `Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'`
  - `Permissions-Policy: camera=(self), microphone=(), geolocation=()`
  - `Referrer-Policy: no-referrer`
  - `X-Content-Type-Options: nosniff`

  Check the policy with `npm run build && npx vite preview` and the same headers. If MediaPipe needs more, loosen only the directive the browser console names, and record why in `stage2-notes.md`.
- [ ] **Step 0b: Deploy.** The founder imports the GitHub repo in Vercel with Root Directory `app` and no Analytics or Speed Insights. Every push to `main` deploys production, and every other branch gets a preview URL. Confirm the deployed page opens the camera on the iPhone over HTTPS, and that the response headers include the CSP.
- [ ] **Step 1: Create the `stage2-notes.md` table.** Columns: device, browser, reported fps, measured camera fps, inference fps, delegate, clock source, fellBack, video size, and whether the left/right labels were correct. Add one row per device and browser: PC Chrome, PC Firefox, iPhone 17 Safari and iPhone 17 Brave. Use the Vercel URL (`dev:lan` stays for quick LAN tests).
- [ ] **Step 2: Founder runs.**
  - For each row: start the camera, raise only the right hand, then only the left, and check the labels.
  - Record a 30 s outstretched-hands step in mirror mode and one in outline mode, and note any felt difference.
  - Fill in the row.
  - If iPhone inference stays under 25 Hz, note it. The design's fallback (capture to memory, analyse after the step) then becomes a Stage 3 task.
- [ ] **Step 3: Write the decisions into `stage2-notes.md`** (clock source per browser, delegate, and any threshold changes). Update the CLAUDE.md layout (`app/src/capture`, `app/src/lab`) and commands (`npm run dev`, `dev:lan`, `build`, `assets`), and the README status.
- [ ] **Step 4: Commit:** `docs: stage 2 device measurements and notes`.
