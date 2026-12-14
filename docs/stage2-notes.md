# Stage 2 notes: camera tracking

Hosting: Vercel (Root Directory `app`, no Analytics or Speed Insights). Headers and build settings are in `app/vercel.json`; `vite` (dev) and `vite preview` serve the same headers (read from that file). Vercel URL: _to be filled in by the founder_. `npm run dev:lan` stays for quick LAN tests.

## Measurements

One row per device and browser. Fill in from the Live status panel of the capture lab.

| Device | Browser | Reported fps | Measured camera fps | Inference fps | Delegate | Clock source | fellBack | Video size | Labels correct (left/right) |
|---|---|---|---|---|---|---|---|---|---|
| PC | Chrome | | | | | | | | |
| PC | Firefox | | | | | | | | |
| iPhone 17 | Safari | | | | | | | | |
| iPhone 17 | Brave | | | | | | | | |

Felt difference between mirror and outline mode: _to be filled in_.

If iPhone inference stays under 25 Hz, note it here. The design's fallback (capture to memory, analyse after the step) then becomes a Stage 3 task.

## How to run the checks

On each device and browser (iPhone: use the Vercel URL over HTTPS):

1. Open the Vercel URL and tap **Start camera**. Allow camera access.
2. Read **Live status** and note: reported fps, camera fps, inference fps, delegate, clock, fellBack, video size.
3. Raise only your right hand: the `right:` line in Live status shows good or warn and the `left:` line shows `no_hand`; this refers to your real right hand. The overlay draws "R" near that wrist. Then raise only the left hand: the `left:` line shows good or warn, the `right:` line shows `no_hand`, and the overlay draws "L". Note whether both were correct.
4. Set View to mirror, Step to 30 s, press **Record step**, and hold both hands outstretched for the whole step. Check the results table.
5. Repeat step 4 with View set to outline. Note any felt difference between mirror and outline.
6. Check the security headers once on the deployed page: `curl -sI <Vercel URL>` (or Safari Web Inspector, Network tab, on the page's response) must list the `Content-Security-Policy` header. The page must show no CSP errors: in Safari this needs the Develop menu from a Mac; without one, the practical check is that **Start camera** works and Live status shows a delegate.
7. Put the numbers in the table above.

## Decisions

- Hosting security headers (CSP, Permissions-Policy, Referrer-Policy, nosniff): the policy given in the design was checked with `npm run build && npx vite preview` and headless Chromium with a fake camera. Nothing had to be loosened: the camera started, the landmarker initialised (GPU delegate, wasm served from `/mediapipe/`), the analysis worker loaded, and a 10 s recording completed and returned results. `style-src 'unsafe-inline'` is needed only for the lab page's inline `<style>`. Correction: that first run was too short to see it, but a longer one showed a CSP violation: MediaPipe's own usage logging trying to reach `odml.pa.googleapis.com` (next item).
- MediaPipe usage logging: tasks-vision ships a logger that POSTs usage data to `https://odml.pa.googleapis.com/v1/log` every 60 s, with no opt-out. It is removed at build time by `app/scripts/vite-no-mediapipe-telemetry.ts` (applied in build, dev and Vitest; tasks-vision is excluded from dependency pre-bundling so the patch applies in dev). The build fails if the logging call is not found exactly once, so a MediaPipe upgrade cannot quietly bring it back. The CSP's `connect-src 'self'` blocks it as a backstop. Checked with headless Chromium for 75 s with the camera running, on `vite preview` and `vite` dev: no request to any other origin and no CSP errors.
- iOS WebKit live camera (first iPhone run): rVFC `metadata.mediaTime` stays constant on live camera streams while `presentedFrames` advances, so the old clock treated every frame after the first as a duplicate and no detection ran. The clock now treats a repeated `presentedFrames` as the only true duplicate and, when `mediaTime` does not increase while frames are presented, falls back for good to `captureTime` (if finite) or `now`, continuing from the last tS without a jump. The same rule applies to `captureTime`: if it is stuck, goes backwards or disappears, the clock switches for good to `now`.
- Hand labels: builds up to `a65c927` labelled the hands the wrong way round (seen on the iPhone, 2026-12-11). MediaPipe tasks-vision 1.3.0 names the subject's own hand in an unmirrored image, so no swap is needed. Exports from those builds carry the opposite label; swap it when using them.
- Ghost hand (lab, 2026-12-11): Guide = right/left shows the target pose (fingers up, back of the hand to the phone, as in the founder's own recordings; the design says arm out, palm down, so confirm the pose before the baseline); Record waits for 1 s of matching before the countdown, with "Start anyway" after 20 s. The live picture is hidden while measuring, so the export says viewMode "outline", plus `guide` with the hand asked for (then not even the skeleton was shown). Guide = off keeps the old behaviour. Pose and tolerances: `GHOST` in `app/src/capture/ghost.ts`; not yet checked with a real hand.
- Tracking jitter (lab, 2026-12-11): estimated in each recording from its fast movement (`jitterRms` in `app/src/dsp/spectral.ts`: median level from 6.5 Hz up, taken as flat across the band) and shown next to the movement size, with and without it (`removed² = size² - jitter²`). Replaces the photo calibration of `08716bc`, which was too hard to do; that build's exports may carry `photoTest` or `calibration`, now unused. On the one photo test (25 fps) it found 94% of the real jitter over 30 s and about 87% over 10 s, so compare steps of the same length; that is the only check. Dividing out the resampling loss (sinc^4) fits simulated white noise better but removed 15% too much on the photo, so it is not used. Jerks, or a tremor above 6.5 Hz, can be partly counted as jitter. Open: `jerksPerMin` read 28-78 per minute on the still photo, so it mostly counts jitter; do not show it until fixed. Movement below 2 Hz (`slowRms`) is not corrected: jitter is not flat there. `ALGORITHM_VERSION` 1.1.0 added `slowRms`, 1.2.0 `jitterRms`.
- Review fixes (2026-12-11): frames with any landmark outside the picture count as missing (MediaPipe guesses those points), and so does a label given to two separate hands; `ALGORITHM_VERSION` 1.3.0. A stopped recording no longer replaces the last complete one for Export. Still open from that review: repeated frames in browsers without requestVideoFrameCallback.
- Shared camera module (T3, 2026-12-11): `CameraSession` in `app/src/capture/cameraSession.ts` owns the source, hand model, frame loop, interruptions and wake lock; the lab uses it and the scan page will. Pages get reason codes and write their own text. Fixed on the way: the abort message survives the camera coming back, Record is off while the camera is lost, and the screen can sleep after a failed start. Checked in headless Chromium with a fake camera; not yet on the iPhone.
- Second review (2026-12-11): a restarted frame count no longer freezes tracking; after an interruption the camera counts as back only once a new frame arrives; "Relax" is spoken when the recording ends, not on the wall clock; a recording missing more than its last 0.5 s is always marked stalled.
- Release check (T2): the Vercel build runs the tests first. Four test files read `fixtures/`, outside Root Directory `app`, so Vercel's "Include source files outside of the Root Directory" must stay on.
- Recording format 2 (T4, 2026-12-11): files keep every frame (those the clock rejects have `tS: null` and are not searched for hands), every hand MediaPipe reports (it is set to look for at most two) under MediaPipe's own label, the browser's frame times, and depth (`z` and `world`, never measured). Hands are labelled when the file is analysed, so the rule can change later. Version 1 files still open. Files are about three times bigger. The founder's nine complete recordings gave identical results before and after. Frames at a changed picture size are not stored: the step is aborted.
- Hand following and comparison window (T5, 2026-12-11): every recording is measured over seconds 2 to 29.5 only, and must reach 29.5 s ("incomplete" otherwise); one stopped after that still counts, whatever stopped it. When a step asks for one hand (`meta.guide`), `app/src/capture/follow.ts` follows that hand by position, because MediaPipe's label can flip; every hand is followed, and the one that has the expected label most often is measured (this replaces the plan's "first hand with the label"; founder, 2026-12-11). It is "wrong_hand" when that label never appears, or in more than 20% of the followed frames that hand has the other label or another hand has the same one. A second sighting of the followed hand is never measured as the other hand. The live "bring your hand back" cue also goes by position, after 0.5 s. Without `meta.guide`, hands go by label. A pause over 0.2 s at either end of the window counts as missing. The lab's 10 s step is gone, as it can't reach 29.5 s. `ALGORITHM_VERSION` 1.4.0; 1.5.0 since the change of which hand is followed.
- Storage and backup (T6, 2026-12-11): `app/src/store`, not yet used by any page (T7 will). Pages use `Store`; only `db.ts` imports Dexie. Recordings have a sixth table, apart from `steps`, so that the history opens without loading them. `finishStep` saves before analysing and hands the recording back if saving fails. Framing marks and average rates are left to T7, as both can be worked out from what is stored. The page must call `discardAbandoned` and `askToKeepData` when it opens. **For T7:** first make `discardAbandoned` safe with a second tab, as it would delete a scan over an hour old that another tab still has open.
- Backup file: one JSON file, one record per line, with counts at the end; `npx tsx scripts/check-backup.ts <file>` (from `app/`) proves one is whole. Coordinates are rounded to 5 decimals (about 0.01 px), as in lab exports. Size: 73 MB for 42 scans of 2 x 30 s in Chromium. **For T10:** read it one line at a time; `parseBackup` loads it whole, which fails on a phone after some months, and in `check-backup.ts` past about 500 MB (some five months of daily scans).
- App screens (2026-12-14): plan in `docs/superpowers/plans/2026-12-14-stage2b-app-screens.md`. Stage A: the design system (`app/src/ui`, shown at `/design-system`), the app shell (`index.html`), the lab moved to `lab.html` (served at `/lab`; Vercel `cleanUrls`), a PWA manifest and the brand kit's fonts and icons in `app/public`. In the lab, hands are drawn mint (right) and ice (left), and the live picture now stays on during a guided recording (founder decision), so those recordings say viewMode "mirror"; the skeleton stays hidden.
- Export in the lab keeps the newest recording that reaches 29.5 s. `parseSession` refuses damaged files.
- Clock source per browser: _to be filled in after device runs_.
- Delegate per browser: _to be filled in after device runs_.
- Threshold changes: _none yet_.

## Rulings made during the build (Claude, on the founder's behalf; each is cheap to revisit)

| Ruling | Cost if wrong |
|---|---|
| Build agents have no camera, so the lab page was checked in headless Chromium with a fake camera. Real-hand checks (labels, results table, real fps) moved to the founder's device runs. | Label or UX bugs surface at the device run instead of during the build. |
| The Vercel import and the device runs are done by the founder. | None. |
| Commits written by Sonnet carry a "Claude Sonnet 5.5" co-author line (accurate attribution). | Cosmetic. |
| Task 4's tests were accepted without a recorded failing-first run; the reviewer confirmed they test real behaviour. | A weak test could slip through. |
| The page fixes the frame loop dying on an error and uses a fresh landmarker per source switch. | Small extra diff. |
| Camera fps is measured from the frames the camera presents (rVFC `presentedFrames`), separately from the tracking rate, overriding the plan's literal wording. A browser without that count falls back to the callback rate, labelled "(callbacks)". | Small extra field. |
| Same-label hand dedupe (two hands both labelled "Left") was left as planned. The lower-scoring hand's raw data is dropped. | Stage 2 lab exports lose the second hand on those frames; must be fixed before Stage 3 stores data. |
| The final fix wave also took the cheap fixes that matter for the device run: landmarker timestamps, first-frame size, wake lock from Start camera, the GPU failure reason, on-page errors, L/R overlay labels, and a purity guard for capture. | Slightly larger fix wave. |
| The recording "aborted" reasons gained "stalled" without a file-format version bump. | None until data is stored. |
| MediaPipe's usage logging is stripped at build time, and the dev server also sends the CSP. | A MediaPipe upgrade fails the build until the patch is updated (intended). |

## Carried to Stage 3 (fix before scans are stored)

1. **Stored rates.** Store step-average camera and inference rates in the meta (`clockFellBack` is done). Today the meta holds the last-2-s rates at the end of the step.
2. **Repeated frames in the rAF fallback.** On live streams, detect new frames with `getVideoPlaybackQuality().totalVideoFrames`. This only matters for browsers without rVFC.
3. **Portrait-aspect test** for `analyzeSession`.
4. **Deferred minor test gaps** (boundary values, StepRunner edge cases, loop/openCamera fakes) and the `fetch-mediapipe` robustness items (hash before write, download timeout).
