# Seismo (tremor tracker): design

Date: 2026-12-05
Status: approved by the founder 2026-12-05 (with camera-distance and comparison additions)
Supersedes: the protocol, scope and staging parts of `Specificație aplicație de măsurare a tremorului.md` (the original spec). Its DSP pipeline, data-flow and privacy rules still apply except where this document changes them.
Evidence base: `reports/Clinical tremor recording protocol.md` (research report, 2026-12-05) and the notes behind it in `research_notes/Clinical tremor recording protocol/`.

## 1. Intent and why

People with hand tremor judge whether a treatment worked from how they feel, and feeling is easily shifted by expectation. The founder's own case: after a Botox injection they felt clearly better and told their neurologist so; at the follow-up the tremor was back to where it started. The app exists to replace "I think it's better" with a **measurement**.

The app is a tool, not an authority. The neurologist remains the source of truth. The app's most important output is a **discrepancy signal**: when the measurements and the user's own perception disagree for a sustained period (data better but I feel the same, or the reverse), that is a reason to book a check-in.

Who it is for: anyone with hand tremor, of any cause, who wants objective tracking over time and a report to bring to their neurologist. The founder is the first user; the app may become a product later.

## 2. Goals

1. Measure hand and finger tremor from the device camera alone, on phone and PC, with no extra hardware.
2. Guide the user through recordings that mirror the neurologist's exam, so the data is clinically meaningful (see §6).
3. Let the user record whenever they choose, with a free-text note and quick tags, so scans form a log ("stressed today", "after injection").
4. Capture the user's own rating **before** showing them results, and show perception and measurement side by side over time, flagging sustained disagreement.
5. Be honest about uncertainty: say "within normal variation" when a change is inside the noise band.
6. Export a one-page PDF report and short hand-only clips for the neurologist.
7. Romanian and English from day one, for the UI and the PDF.

## 3. Non-goals

- No diagnosis, no tremor-type labels ("Parkinsonian", "functional", "dystonic"), no treatment advice.
- No server, accounts, cloud sync, telemetry or analytics. Data never leaves the device except through a user-initiated export.
- No clinician portal or sharing service.
- No overnight or background recording in the web version (browsers stop sensors when the page is hidden).
- No importing of videos, sensor files (phyphox, wearables) or data from the old "Jurnal de tremor" prototype. The app measures live through the camera; the user never records a video elsewhere and loads it in. (Restoring the app's own backup is the only import.)
- No native-store app in this phase (see §5): the web app is built so it can be wrapped later.

## 4. Anti-goals (failure even if it technically works)

- **Noise presented as progress.** If a 20% dip on one day reads as "improvement", the app repeats the Botox experience with numbers. Day-to-day amplitude varies ~30%; a real change is ~50–73%. The UI must make this impossible to misread.
- **False precision.** Showing amplitude in millimetres without calibration, or to more digits than the method supports (camera amplitude error is 5–10 mm).
- **Results that bias the self-rating.** Showing numbers before the user rates their own tremor defeats the comparison.
- **Scans that can't be compared.** Different positions, distances or durations between scans silently mixed in one trend.
- **Anything a user could read as a diagnosis.**
- **Leaking identity.** Clips showing the face; a report containing name or identifiers unless the user types them in.

## 5. Approaches considered

| Approach | Trade-offs | Decision |
|---|---|---|
| 1. Installable web app (PWA) only | One codebase for PC and phone, no store, fast to iterate. Limits: clips reach camera roll via share sheet only; camera ~60 fps cap; browser motion-sensor readings may be rounded; iOS Safari quirks. | Base of the chosen approach |
| **2. Web app first, wrapped later (Capacitor) for App Store / Google Play** | Same as 1 now; later the wrapper adds direct camera-roll saving, unrounded native sensors, store presence. Costs store accounts and review only when chosen. | **Chosen by the founder** |
| 3. Native apps from the start (Swift/Kotlin or Flutter) | Best camera/sensor access, but PC needs a separate app, 2–3 codebases, much slower to a usable tool. | Rejected |

Consequence of choosing 2: keep platform-specific code (file saving, sensors, camera) behind small interfaces so a Capacitor implementation can replace the browser one without touching the rest.

## 6. What a recording is

Grounded in the research report (MDS 2018 consensus, MDS-UPDRS, TETRAS, clinical neurophysiology batteries). The clinical value comes from recording the right **conditions**, per hand, long enough, more than from precision.

### 6.1 Two protocols

**Quick check** (~3 min, for everyday logging, any time the user wants):

| Step | Hands | Duration |
|---|---|---|
| Rest: forearms supported, hands relaxed | both in frame | 30 s |
| Arms outstretched forward, palms down, fingers apart | left, then right | 30 s each |
| Slow finger-to-nose to a fixed target | left, then right | 5 cycles each |

**Full assessment** (~15 min, e.g. before a neurology visit): the quick-check steps plus:

| Step | Purpose (shown to the user in plain words) |
|---|---|
| Rest while counting backward from 100 by 7, aloud | Does thinking change the tremor? |
| Wing posture: elbows out, hands near nose level | Second standard posture |
| Position series: palm down → thumb up → palm up (10 s each), then a slow 10 s forearm rotation | Position-dependent tremor; where it is weakest (important for dystonic tremor; video matters here) |
| Spiral and dot hold (pen ~1 mm over a dot, 10 s), photographed or drawn on touchscreen | Standard drawing tasks |
| Writing a sentence (dominant hand), other hand held out in frame | Writing tremor; mirror movements |
| Fist squeeze or soft object squeeze | Tremor while gripping |
| Arms out holding a ~0.5–1 kg bottle | Does weight change the frequency? |
| Affected hand held out while the other taps along to an on-screen metronome (≈1.5, 2.5, 4 Hz, 20 s each) | Does the tremor follow the other hand's rhythm? |

**Personal task (optional, founder decision: keep):** any user can define one task of their own once (name, instruction text, hand, duration; e.g. "hand on mouse, normal use, 60 s"), because many tremors appear only in a specific task. Once defined, it can be added to the quick check and is always part of the full assessment. It is recorded and analysed like any other step and shown under its own name in results and the PDF.

Full-assessment results are shown as **observations** ("frequency 0.4 Hz lower with weight"), never as interpretations.

### 6.2 Setup rules for every scan

- Phone or webcam fixed (propped/tripod), landscape, at one of two distances (wide or close, see §11a); on-screen framing guide checks that the hands are fully in frame and roughly the same size as in the user's reference framing for that distance; warns otherwise.
- Bright, flicker-free light; plain background; sleeves up, jewellery off.
- On-screen instructions with countdown; spoken or visual cue at posture onset; posture-onset time stored (delayed "re-emergent" tremor matters clinically).
- Live tracking-quality indicator. First 2 s of each step trimmed.
- Request 60 fps; store achieved camera fps and achieved landmark-inference rate. Warn below 25 Hz effective; mark the step invalid below 20 Hz or with >10% missing frames.
- "Don't try to suppress the tremor." "Straighten, don't over-stretch."

### 6.3 Optional modes

- **Calibrated size (marker mode):** the user places a known-size reference (a bank card, 85.6 mm, or a printable marker the app provides) at hand depth at the start; amplitude can then be shown with an estimated cm band and its uncertainty. Without calibration, amplitude is a relative index only. Markers on fingertips are **not** used by default: no study validates them and multiple markers disrupt hand tracking. Any marker feature is labelled experimental until validated in-house (§10).
- **Phone sensor add-on:** phone strapped to the back of the hand; repeat rest, outstretched and weighted posture. Accelerometer + gyroscope. Treated as a cross-check of frequency and as rotation data, flagged as "mass-loaded". Permission requested directly on a tap (iOS rule). Screen wake lock held during recording.

## 7. The user's experience

### 7.0 No need to remember anything (founder requirement)
The user should never have to remember how to do a scan. Every scan is fully guided every time: each step shows a short animation or picture of the position, a one-line instruction, a countdown and live feedback ("move your left hand into the frame", "hold still"). The app opens the camera itself and moves through the steps automatically; no video is recorded outside the app and loaded in. Home screen: one big "Start quick check" button, plus history and report.

### 7.1 First run
Language choice (RO/EN, changeable later). Short profile, all optional except hands: which hand(s) have tremor, dominant hand, year symptoms started. Disclaimer: measurement tool, not a medical device, not a diagnosis. A guided reference scan sets the camera framing other scans are compared to.

### 7.2 A scan
1. Pick quick check or full assessment.
2. **Self-rating first:** "How is your tremor right now?" 0–10 slider, plus optional tags (stress, caffeine, alcohol, poor sleep, medication taken, after exercise, other) and a free note. Results stay hidden until this is saved.
3. Guided steps with camera preview, landmark overlay, countdown.
4. Results: per hand and per condition, frequency, relative amplitude, regularity, and a comparison with the user's recent baseline phrased as "within normal variation" / "lower than usual" / "higher than usual".
5. Clip offer: the app proposes the worst 10–20 s of each condition, cropped to the hands; user keeps or discards each.

### 7.3 History and trend
- Timeline of scans with tags and notes.
- **Events:** dated markers independent of scans ("Botox injection", "started medication X", "stopped Y"), drawn as vertical lines on all trend charts.
- Trend chart per condition: measured amplitude (log scale) with a shaded band for normal variation, and the user's self-rating on the same time axis.
- **Comparing scans across days (founder addition):** a Compare view where the user picks two sets of scans — two date ranges, before vs after an event ("2 weeks before Botox vs 2 weeks after"), or tagged vs untagged ("stressed vs not") — and sees, per condition and per finger, the change in frequency, amplitude, regularity and flexion, plus the change in self-rating. Each difference is labelled against normal variation ("no clear change" / "clearly lower" / "clearly higher") and shows how many scans and days each set contains; sets too small (fewer than 3 scans on 3 days) are marked "not enough data". Only scans with the same device and framing are compared. A progress view shows the same metrics as a rolling multi-day average over time. A chosen comparison can be added to the PDF report.
- **Discrepancy notice:** when, over at least 3 days of scans, measurement and self-rating move in clearly different directions (one outside its normal band, the other not, or opposite), the app shows a neutral notice: "Your measurements and how you rate your tremor have differed for N days. Consider mentioning this to your neurologist." Exact rule left to the builder within these bounds; it must never fire on a single scan.

### 7.4 Exports
- **PDF report (one page, RO or EN, user's choice):** period covered; left vs right table per condition (frequency median/range, relative amplitude geometric mean + spread, regularity, % time with tremor, posture onset delay); observations panel from full assessments, labelled "observations, not a diagnosis"; trend chart with events and self-rating; tag summary; methods footer (fps, calibration, limitations). No name or identifiers unless the user types them into an optional field.
- **Clips:** on phone via the system share sheet (user taps "Save video" / save to gallery); on PC, Chrome/Edge write into a folder the user picks once (File System Access API), other browsers download to the default folder. Clips are hand-cropped so the face is not in them.
- **Full backup:** export and import of all data as one file, because local-only data is lost with the device. Prompted periodically.

## 8. Measurements

From the original spec, kept: landmarks wrist 0, MCPs 5/9/13/17, PIPs 6/10/14/18, tips 4/8/12/16/20 (thumb added: "all the fingers"; all 21 landmarks stored raw); normalise by wrist–middle-MCP distance; subtract wrist motion for finger signals and keep it separately for whole-hand tremor; uniform resampling with gaps flagged, never invented; 2–20 Hz zero-phase Butterworth band; <1 Hz low-pass for slow posture drift; Welch spectra; per-window frequency variability; jerk events; inter-finger coherence; quality score.

Changed or added on the evidence:
- **Use 2D (x, y) only.** MediaPipe's depth coordinate worsens amplitude error.
- **Whole-hand signals** too (wrist and palm centroid), not only fingers, so non-finger tremor (wrist, forearm rotation) is captured.
- **Per-finger for all five fingers** of the scanned hand; summaries per hand.
- **Amplitude** reported as a relative index on a log scale; in cm only when calibrated, with an uncertainty band.
- **Regularity:** half-power bandwidth and tremor stability index (TSI), alongside the spec's peak-power ratio and spectral entropy. Verify the TSI definition against di Biase et al., Brain 2017, before implementing.
- **Finger flexion posture (founder decision: keep):** per-finger MCP flexion angle (wrist→MCP vs MCP→PIP) and its slow drift during a step, from the <1 Hz band. Labelled an estimate in the UI and the PDF, since 2D angles depend on camera angle; compared only within the same device and reference framing.
- **Posture-onset delay:** time from posture onset to tremor exceeding baseline.
- **Manoeuvre deltas:** rest vs counting (Δamplitude, Δf), loaded vs unloaded (Δf), entrainment (peak shift toward metronome rate, tapping accuracy), within-session frequency variability, left–right frequency difference.
- **Normal-variation band** per user and condition, from their own history (default ±50% until enough scans exist).
- **Algorithm version** stored with every result; results recomputable from stored landmarks.

## 9. Constraints and decided "how"

Decided with the founder:
- Web app first (PWA), wrappable later with Capacitor; platform-specific code behind interfaces.
- Camera-first; phone motion sensor optional.
- Short hand-cropped clips; saved via share sheet on phones, chosen folder on PC.
- Romanian and English from day one, UI and PDF.
- Self-rating before results; perception vs measurement trend; discrepancy notice; dated events.
- Local-only data; no accounts or server.

From the original spec, still in force: TypeScript; Vite; MediaPipe Tasks Vision Hand Landmarker; processing in a Web Worker; IndexedDB via Dexie; Python `analysis/` with pytest for independent validation; Vitest on synthetic signals; real recordings never committed to git.

## 9a. Devices and browsers (founder answer)

No browser is required. The app must work on every current mainstream browser: on PC Chrome, Edge, Brave and Firefox; on iPhone Safari and Brave; on Android Chrome. Browser-specific capabilities are progressive enhancements with a working fallback (e.g. folder saving via File System Access API where available, plain download elsewhere, including Firefox and Brave where it is unavailable or disabled).

The founder's main device, and the first performance and test target for each stage, is an **iPhone 17**. On iPhone every browser (Safari, Brave) uses Apple's WebKit engine, so Safari's limits apply to all of them: motion-sensor permission on a tap, no folder access, MediaPipe GPU support and camera frame rate to be verified at stage 2. If live landmark inference on the iPhone stays under 25 Hz, the step is captured to memory and analysed right after it ends (invisible to the user; no file handling). Each stage's real-recording demo runs on the iPhone and on one PC browser.

## 9b. Storage, security and hosting (founder decision, 2026-12-06)

- **Local only, permanently.** No accounts, no server database and no clinician access, now or planned. The founder considered Supabase (auth, profiles, neurologist roles) and chose against it. The user gives the neurologist a PDF report or an export file themselves.
- **Storage:** IndexedDB (via Dexie) in the browser, scoped to the app's origin. It holds scans, raw landmarks, metrics, self-ratings, tags, notes and events. Comparisons and trends across days run on this local data, offline.
- **What protects the data:** the browser's same-origin isolation (no other site or app can read it), and the device's own encryption (iPhone data protection; disk encryption on PCs where the user has enabled it). There is no app-level encryption: anyone using the unlocked device and browser profile can read it, and a forgotten passphrase would otherwise mean lost data.
- **Keeping the app's own code honest:** no third-party scripts, fonts or CDNs at runtime (MediaPipe wasm and model are served from the app's origin); no analytics or telemetry (including Vercel Analytics and Speed Insights); a strict Content-Security-Policy and related security headers on the host.
- **The main risk is loss, not theft.** Mitigations:
  - Ask for persistent storage (`navigator.storage.persist()`).
  - Guide iPhone users to "Add to Home Screen": Safari erases site data after 7 days without a visit, but not for Home Screen apps.
  - Backup export with periodic reminders (§7.4).
  - Explain that each browser keeps its own copy (Safari and Brave on one iPhone do not share data). The backup file is the way to move or merge data (§11a).
- **Hosting:** the static build is served by Vercel over HTTPS (needed for the camera). Vercel serves files only and never receives scan data; like any web host it sees ordinary request logs (IP address, time, URL). Vercel's free Hobby plan covers personal, non-commercial use; a commercial launch needs a paid plan.

## 10. Validation (before trusting the numbers)

- Synthetic signals with known frequency, amplitude, variability and injected jerks (Vitest; frequency within ±0.1 Hz).
- Same recordings recomputed in Python `analysis/`.
- Camera vs phone sensor on the same hand at the same time: frequencies within ±0.3 Hz.
- On-device test of browser motion-sensor resolution (possible 0.1 m/s² rounding) on at least one iPhone and one Android phone before the sensor add-on is offered.
- Effective landmark rate on a low-end phone; if under 25 Hz, record video locally and analyse after the step instead of live.
- Test–retest: same condition 3× in a day.
- Markers stay "experimental" until compared against the phone sensor.

## 11. Delivery order (each stage ends with passing tests and a real recording)

1. **Signal core:** DSP and metrics on synthetic signals; Python cross-check.
2. **Camera tracking:** live camera (a video-file input exists only as a developer test tool, not a user feature), landmark overlay, quality indicator, fps measurement, raw landmark export.
3. **Quick check end to end:** first run, self-rating, guided steps, storage, results, history, RO/EN.
4. **Trends, comparison and report:** events, perception vs measurement chart, Compare view across days, normal-variation band, discrepancy notice, PDF, clips, backup.
5. **Full assessment:** remaining tasks, metronome, observations panel.
6. **Optional modes:** calibration marker, phone sensor add-on.
7. **Wrapping (when chosen):** Capacitor builds, native file saving and sensors.

## 11a. Calls made after the builder review (proposed by Claude, open to correction)

- **Two camera distances (founder decision).** *Wide* framing, device about 1.5–2 m away, slightly above and to the side, torso and both hands in view: rest with both hands, counting, wing posture, finger-to-nose, writing, metronome. *Close* framing, the hand about 30–50 cm from the device and filling most of the frame: hand- and finger-specific steps (outstretched posture per hand, position series, fist squeeze, weighted posture, personal task if hand-focused), for better per-finger tracking. Steps are ordered so each scan changes framing at most once (all wide steps, then all close steps); the app shows a clear "now bring your hand closer" screen with a picture when it changes. Each step stores its framing; each device keeps one reference framing per framing type, and only scans with the same framing are compared.
- **Face in clips:** clips are cropped to the hands; for steps where the hands are near the face (finger-to-nose, wing posture), the face is blurred using MediaPipe Face Detector, from the same library. The user previews every clip before saving. Video is buffered only for the steps where clips are offered and only if the device keeps the landmark rate ≥25 Hz while recording; otherwise clips are skipped for that step and the user is told.
- **Per-finger results are reported**, not just per-hand summaries, so a tremor confined to some fingers is not averaged away. The PDF shows per-finger frequency and amplitude for the affected hand(s) and adds jerks/min.
- **More than one device:** every record has a stable ID; importing a backup **merges** histories. Each scan stores its device; each device has its own reference framing and normal-variation band; trend charts can show all devices but mark which device each point came from.
- **Spiral, dot hold, writing:** recorded only (photo of the paper or a clip), not analysed, in this version. Paper is used, not the touchscreen, because the device is propped up as the camera.
- **Phone sensor add-on** is a sensor-only scan for users. Simultaneous camera-vs-sensor comparison is in-house validation only, done with manual file transfer and the Python `analysis/` scripts.

## 11b. Camera choice (founder decision, 2026-12-05)

- **Front (selfie) camera is the default** on phones, so on-screen guidance stays visible; PCs use their user-facing webcam, so all devices behave alike. Back camera may be offered later only if validation shows the front camera is inadequate.
- Hand-tracking input is ~224 px, so resolution matters less than hand size in frame (handled by close framing). Frame rate is the real limit; stage 2 measures the achieved front-camera fps on the iPhone 17 in Safari and Brave.
- **Mirroring:** the front-camera image is mirrored; left/right hand labels must be correct (test with a known hand at stage 2).
- **Lighting check** before a scan (front cameras blur more in dim light).
- **Spoken cues** ("hold… 3, 2, 1, relax") in RO/EN alongside on-screen guidance.
- **To test at stage 2:** during measured seconds, show a simplified hand outline and countdown instead of a full live mirror, in case watching oneself changes the tremor.

## 12. Left to the builder

- UI framework (React or Svelte), PDF library (must embed a font with Romanian diacritics ă â î ș ț), chart library (uPlot or Observable Plot), i18n library.
- Exact discrepancy rule and normal-band statistics, within §7.3 and §8.
- Clip encoding (MediaRecorder format per browser) and crop method.
- Visual design.
