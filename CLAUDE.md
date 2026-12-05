# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

Pre-implementation. The only source of truth is `Specificație aplicație de măsurare a tremorului.md` (Romanian; the spec refers to it as `SPEC.md`). No code, build tooling or git repo exists yet. The spec's own workflow: implement **one stage at a time, with tests, and ask before moving to the next stage**. After Stage 1, update this file with the chosen stack details and the real build/test commands.

## What the app is

A personal, local-first PWA (TypeScript) that measures finger tremor from the camera (MediaPipe Hand Landmarker) and accelerometer, producing objective metrics a patient brings to their neurologist. Clinical context: right-hand distal dystonic tremor affecting fingers III–V; finger II is the control, and the left hand is the asymmetry control. It replaces an older prototype ("Jurnal de tremor") that tracked one point via template matching on uploaded video and read phyphox CSVs.

Hard rules from the spec:
- **Not a medical device**: the UI shows measurements and trends only, never diagnostic labels. Interpretation thresholds (regular/moderate/irregular) are advisory and adjustable.
- **Data never leaves the device**: no account, no server, no telemetry. Export is manual (JSON/CSV raw, one-page PDF report with no identifying data).
- Real recordings stay out of git (`.gitignore`); fixtures must be synthetic or anonymized.
- Dropped frames are flagged, never invented. >10% missing frames ⇒ invalid session.
- Every session stores the **algorithm version** so old data can be recomputed.

## Planned architecture

```
app/        PWA: src/capture, src/tracking, src/dsp, src/storage, src/report, src/ui
analysis/   Python (numpy, scipy, pandas, Jupyter) — independent re-implementation to validate the TS DSP
fixtures/   synthetic signals and anonymized test recordings
```

Stack: Vite + TypeScript + (Svelte or React — undecided), MediaPipe Tasks Vision, `getUserMedia` at 60 fps when possible with `requestVideoFrameCallback` for exact timestamps, `DeviceMotionEvent` (iOS needs permission) + phyphox CSV import, processing in a Web Worker, IndexedDB via Dexie, uPlot or Observable Plot. Tests: Vitest on synthetic signals; pytest in `analysis/`.

One-directional data flow: capture → timestamped hand landmarks → per-finger signals → filtering → metrics → saved session → report.

### DSP pipeline (order matters)

1. Landmarks used: wrist 0, MCPs 5/9/13/17, tips 8/12/16/20, each with frame time.
2. Normalize by wrist–MCP III distance (landmarks 0–9) and subtract wrist motion.
3. Per finger: MCP flexion angle (wrist→MCP vs MCP→PIP vectors) and tip displacement along principal axis (PCA).
4. Resample to uniform rate by linear interpolation; mark gaps.
5. Filter: 2–20 Hz bandpass (Butterworth order 4, zero-phase) for tremor; separate <1 Hz lowpass for slow posture/flexion drift.
6. Welch spectrum (4 s Hann windows, 50% overlap): peak freq, half-power width, power within ±1 Hz of peak, spectral entropy. Regularity R = power within ±1 Hz of peak / power in 2–20 Hz.
7. Variability: peak frequency over 4 s windows, 1 s step; SD and CV.
8. Jerks: velocity peaks > median + 5×MAD, duration <150 ms, counted per minute.
9. Inter-finger spectral coherence at peak frequency.
10. Quality: mean detection confidence, % valid frames, lighting; below threshold ⇒ session marked unreliable.

Metrics are computed separately for fingers III, IV, V (II as control).

### Data model (IndexedDB)

- `Session`: id, local datetime, protocol, steps, algorithm version, device, actual fps.
- `Step`: session id, type, hand, duration, quality score, compressed raw landmarks (Float32Array), per-finger metrics.
- `Context`: caffeine (hours since), nicotine, sleep hours, stress 0–10, medication + dose, sensory symptoms (fingers, duration), free notes.

Standard ~5 min protocol: rest 30 s, posture 30 s, lateral posture 30 s, mouse 60 s, action 30 s, entrainment 30 s (left hand taps 3 Hz to metronome, right in posture), left-hand posture 30 s. Sessions must support before/after-treatment comparison.

## Stages

1. **DSP core** — `dsp` module + synthetic signal generator (5 Hz sine, variable-frequency sine, noise, sine with injected jerks). Tests check frequency within ±0.1 Hz and jerk count.
2. **Video tracking** — Hand Landmarker on file and live camera, landmark overlay, raw landmark export; verify real fps and dropped frames.
3. **Guided sessions** — standard protocol, context form, IndexedDB storage, history.
4. **Accelerometer** — live DeviceMotion + phyphox CSV import, time-aligned with video.
5. **Report & trends** — time charts with treatment markers, PDF for the doctor.

Validation targets: video vs accelerometer peak frequency agree within ±0.3 Hz; TS results cross-checked against `analysis/` Python on the same data.
