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
- Clock source per browser: _to be filled in after device runs_.
- Delegate per browser: _to be filled in after device runs_.
- Threshold changes: _none yet_.
