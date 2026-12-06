# Stage 2 notes: camera tracking

Hosting: Vercel (Root Directory `app`, no Analytics or Speed Insights). Headers and build settings are in `app/vercel.json`; `vite preview` serves the same headers (read from that file). Vercel URL: _to be filled in by the founder_. `npm run dev:lan` stays for quick LAN tests.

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

- Hosting security headers (CSP, Permissions-Policy, Referrer-Policy, nosniff): the policy given in the design was checked with `npm run build && npx vite preview` and headless Chromium with a fake camera. No CSP violations appeared and nothing had to be loosened: the camera started, the landmarker initialised (GPU delegate, wasm served from `/mediapipe/`), the analysis worker loaded, and a 10 s recording completed and returned results. `style-src 'unsafe-inline'` is needed only for the lab page's inline `<style>`.
- Clock source per browser: _to be filled in after device runs_.
- Delegate per browser: _to be filled in after device runs_.
- Threshold changes: _none yet_.
