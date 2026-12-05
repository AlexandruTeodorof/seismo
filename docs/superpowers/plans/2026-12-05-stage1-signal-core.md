# Stage 1 — Signal Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tested TypeScript signal-processing library that turns timestamped hand landmarks into tremor metrics, cross-checked against an independent Python/SciPy reference.

**Architecture:** Pure functions in `app/src/dsp/`, no UI and no browser APIs (later stages call them from a Web Worker). Every input is first resampled to a fixed analysis rate of 64 Hz so a 4 s window is exactly 256 samples and a radix-2 FFT suffices. Python in `analysis/` generates reference inputs and SciPy outputs as JSON fixtures in `fixtures/reference/`; TypeScript tests read those fixtures, so the two implementations never share code.

**Tech Stack:** Node 24, TypeScript 5 (strict), Vitest; Python 3.14, numpy, scipy, pytest. No runtime dependencies in `app/` for this stage.

**Spec:** `docs/superpowers/specs/2026-12-05-tremor-tracker-design.md` (§8 Measurements, §10 Validation, §11 stage 1). Original DSP pipeline: `Specificație aplicație de măsurare a tremorului.md` → "Procesarea semnalului".

## Global Constraints

- Tremor band: 2–20 Hz, Butterworth order 4, zero-phase. Upper edge = `min(20, 0.45 × sourceFps)` (camera at 30 fps cannot see 20 Hz).
- Slow posture band: low-pass 1 Hz, Butterworth order 4, zero-phase.
- Welch: Hann (periodic) windows of 4 s, 50% overlap, density scaling, constant detrend, mean averaging.
- Frequency variability: peak frequency on 4 s windows, 1 s step; report SD and CV.
- Jerks: |velocity| peaks above median + 5 × MAD (raw MAD, unscaled), duration < 150 ms, reported per minute.
- Missing data: resampled points inside gaps are flagged, never treated as real data. A step with > 10% missing is invalid.
- Use landmark x, y only. Never use MediaPipe z.
- Landmarks used: wrist 0; thumb 1–4; MCP 5/9/13/17; PIP 6/10/14/18; tips 4/8/12/16/20. All five fingers are analysed.
- Normalise positions by hand size = median over valid frames of the wrist (0) to middle MCP (9) distance.
- Every result carries `ALGORITHM_VERSION` (start at `"1.0.0"`).
- Synthetic-signal accuracy target: peak frequency within ±0.1 Hz.
- No real recordings in git. Fixtures are synthetic only.

## Review Focus

1. **Low frame rate (24–30 fps):** the band's upper edge must shrink and the 5 Hz peak still be found within ±0.1 Hz; no filter instability. → test in Task 5 and Task 10.
2. **Gaps and dropped frames:** a 2 s hole must be flagged invalid, not smoothed into fake tremor; > 10% missing marks the step invalid. → test in Task 3.
3. **Messy browser timestamps:** duplicate or non-increasing frame times must be dropped, not crash or produce NaN. → test in Task 3.
4. **Too-short recording** (under one 4 s window): metrics return `null` with reason `"too_short"`, not NaN or a throw. → test in Task 10.
5. **No tremor at all** (still hand, noise only, or a zero signal): no NaN anywhere; regularity low; entropy defined when power is zero. → test in Task 6.

---

## File Structure

```
.gitignore
CLAUDE.md                          (update in Task 11)
app/package.json, tsconfig.json, vitest.config.ts
app/src/dsp/
  types.ts        shared types + constants (ANALYSIS_FS, ALGORITHM_VERSION)
  synth.ts        synthetic signal generators (test support, also used in demos)
  resample.ts     irregular timestamps → uniform 64 Hz + validity mask
  fft.ts          radix-2 complex FFT
  butter.ts       Butterworth design → second-order sections
  filtfilt.ts     zero-phase SOS filtering (scipy.sosfiltfilt semantics)
  welch.ts        Welch PSD and cross-spectral density
  spectral.ts     peak, regularity, half-power bandwidth, entropy, power
  variability.ts  windowed peak-frequency SD / CV
  jerks.ts        jerk event detection
  tsi.ts          tremor stability index
  coherence.ts    magnitude-squared coherence at a frequency
  landmarks.ts    landmark frames → per-finger and whole-hand signals
  analyze.ts      full pipeline: frames → HandMetrics
  *.test.ts       next to each module
analysis/requirements.txt, tremor_ref.py, make_fixtures.py, tests/test_reference.py
fixtures/reference/*.json          (generated, committed)
```

---

### Task 1: Repository and toolchain

**Files:**
- Create: `.gitignore`, `app/package.json`, `app/tsconfig.json`, `app/vitest.config.ts`, `app/src/dsp/types.ts`, `app/src/dsp/types.test.ts`, `analysis/requirements.txt`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export const ANALYSIS_FS = 64;
  export const ALGORITHM_VERSION = "1.0.0";
  export interface UniformSignal { fs: number; x: Float64Array; valid: Uint8Array } // valid[i]=1 real, 0 inside a gap
  export type Finger = "thumb" | "index" | "middle" | "ring" | "little";
  export const FINGERS: readonly Finger[];
  export interface Sos { sections: Float64Array[] } // each [b0,b1,b2,a0,a1,a2], a0 = 1
  ```

- [ ] **Step 1:** `git init` in the project root. `.gitignore` contains: `node_modules/`, `analysis/.venv/`, `__pycache__/`, `.ipynb_checkpoints/`, `recordings/`, `*.webm`, `*.mp4`, `*.mov`, `.DS_Store`.
- [ ] **Step 2:** `app/package.json` (private, `"type": "module"`, scripts `test: vitest run`, `test:watch: vitest`, `typecheck: tsc --noEmit`), dev-deps `typescript`, `vitest`. `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, target ES2022, module ESNext, moduleResolution bundler. Run `cd app && npm install`.
- [ ] **Step 3:** Write `types.test.ts`: asserts `ANALYSIS_FS === 64`, `FINGERS` equals `["thumb","index","middle","ring","little"]`. Run `cd app && npx vitest run src/dsp/types.test.ts` → FAIL (module missing).
- [ ] **Step 4:** Implement `types.ts`. Re-run → PASS. `npm run typecheck` → no errors.
- [ ] **Step 5:** `analysis/requirements.txt`: `numpy>=2.3`, `scipy>=1.16`, `pytest>=8`. Run `cd analysis && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt` → succeeds.
- [ ] **Step 6:** Commit: `git add -A && git commit -m "chore: scaffold app and analysis toolchains"` (include the spec, plan, research and CLAUDE.md already in the folder).

### Task 2: Python reference and fixtures

**Files:**
- Create: `analysis/tremor_ref.py`, `analysis/make_fixtures.py`, `analysis/tests/test_reference.py`, `fixtures/reference/filter.json`, `fixtures/reference/welch.json`, `fixtures/reference/metrics.json`

**Interfaces:**
- Produces (`tremor_ref.py`, SciPy-based, independent of the TS code):
  - `bandpass(x, fs, lo, hi) -> ndarray` = `sosfiltfilt(butter(4, [lo, hi], "band", fs=fs, output="sos"), x)`
  - `lowpass(x, fs, fc) -> ndarray` (same, `"low"`)
  - `psd(x, fs, nfft=256) -> (f, p)` = `welch(x, fs, window="hann", nperseg=4*fs, noverlap=2*fs, nfft=nfft, detrend="constant", scaling="density")`
  - `peak_hz(x, fs, lo, hi) -> float` (Welch with nfft=1024, argmax in band, parabolic interpolation on the 3 bins)
  - `regularity(f, p, fp) -> float`, `spectral_entropy(f, p, lo, hi) -> float`, `coherence_at(x, y, fs, f0) -> float` (`scipy.signal.coherence`, nperseg 256, noverlap 128)
- Produces fixtures (JSON, all arrays as plain number lists, `fs = 64`):
  - `filter.json`: `{ cases: [{ name, fs, lo, hi | null, kind: "band"|"low", input: number[], output: number[] }] }` — cases: 5 Hz sine + 0.3 Hz drift + noise, 60 s; band 2–20; band 2–13.5; low 1 Hz.
  - `welch.json`: `{ cases: [{ name, fs, nfft, input, f, p }] }` — 60 s mixtures; nfft 256 and 1024.
  - `metrics.json`: `{ cases: [{ name, fs, lo, hi, input, peakHz, regularity, spectralEntropy, coherenceWith?: number[], coherence? }] }`.
  - Inputs generated with `numpy.random.default_rng(20261205)`.

- [ ] **Step 1:** Write `tests/test_reference.py`: `peak_hz` of a 60 s 5.0 Hz sine at 64 Hz is within 0.02 of 5.0; of a 7.3 Hz sine within 0.05; `regularity` of a pure sine > 0.9 and of white noise < 0.3; `coherence_at` of two noisy copies of one 5 Hz sine > 0.9. Run `cd analysis && .venv/bin/pytest` → FAIL (import error).
- [ ] **Step 2:** Implement `tremor_ref.py`. Run → PASS.
- [ ] **Step 3:** Implement `make_fixtures.py`, run `.venv/bin/python make_fixtures.py` → writes the three JSON files.
- [ ] **Step 4:** Commit `feat(analysis): SciPy reference and fixtures`.

### Task 3: Synthetic signals and resampling

**Files:**
- Create: `app/src/dsp/synth.ts`, `app/src/dsp/resample.ts`, `app/src/dsp/resample.test.ts`, `app/src/dsp/synth.test.ts`

**Interfaces:**
- Produces (`synth.ts`; all take a seed so tests are deterministic; output `{ t: Float64Array; x: Float64Array }` in seconds):
  - `rng(seed: number): () => number` (mulberry32)
  - `sine(opts: { hz: number; amp: number; durationS: number; fps: number; phase?: number; jitterS?: number; seed?: number })` — `jitterS` adds uniform timestamp jitter
  - `chirpByWindow(opts: { hzPerSecond: (tS: number) => number; amp; durationS; fps })` — instantaneous frequency follows the function (phase = 2π∫f)
  - `addNoise(sig, sd: number, seed: number)`
  - `injectJerks(sig, opts: { timesS: number[]; amp: number; durationMs: number })` — raised-cosine step of the given duration and height at each time
  - `dropFrames(sig, opts: { fromS: number; toS: number })` — removes samples in the range
- Produces (`resample.ts`):
  - `cleanTimestamps(t: Float64Array, x: Float64Array): { t: Float64Array; x: Float64Array }` — drops non-finite values and any sample whose time is ≤ the previous kept time
  - `estimateSourceFps(t: Float64Array): number` = 1 / median interval
  - `resampleUniform(t: Float64Array, x: Float64Array, fs = ANALYSIS_FS): UniformSignal & { missingFraction: number; sourceFps: number }`
  - Rule: linear interpolation on a grid from `t[0]` to `t[last]`; a grid point is invalid (`valid=0`) when it lies inside a source interval longer than 1.5 × median interval. `missingFraction` = invalid count / grid length.

- [ ] **Step 1: Failing tests.**
  - `resample`: 10 s 5 Hz sine at 60 fps with 2 ms jitter → output length `10*64 ± 1`, all valid, max abs error vs analytic sine < 0.02 × amp.
  - Gap: same signal with frames 4–6 s dropped → samples in 4.05–5.95 s all have `valid=0`, `missingFraction` between 0.19 and 0.21.
  - 5% dropped frames spread randomly (every ~20th frame) → `missingFraction` < 0.10.
  - `cleanTimestamps`: input times `[0, 0.016, 0.016, 0.010, 0.033, NaN]` keeps `[0, 0.016, 0.033]`.
  - `estimateSourceFps` of 30 fps input ≈ 30 ± 0.5.
  - `synth`: `chirpByWindow` with f(t)=4+0.1t has zero-crossing rate near 4 Hz at the start and 5 Hz at 10 s (±0.1).
- [ ] **Step 2:** Run `npx vitest run src/dsp/resample.test.ts src/dsp/synth.test.ts` → FAIL.
- [ ] **Step 3:** Implement both files.
- [ ] **Step 4:** Re-run → PASS. Commit `feat(dsp): synthetic signals and uniform resampling`.

### Task 4: FFT and Welch

**Files:**
- Create: `app/src/dsp/fft.ts`, `app/src/dsp/welch.ts`, `app/src/dsp/welch.test.ts`, `app/src/dsp/fixtures.ts` (test helper: `loadFixture(name: string): any` reading `../../../fixtures/reference/<name>.json` via `node:fs`)

**Interfaces:**
- Produces:
  - `fft(re: Float64Array, im: Float64Array): void` — in-place, length must be a power of two (throw otherwise)
  - `hann(n: number): Float64Array` — periodic (scipy `get_window("hann", n)`)
  - `welchPsd(x: Float64Array, fs: number, opts?: { nperseg?: number; noverlap?: number; nfft?: number }): { f: Float64Array; p: Float64Array }` — defaults nperseg = 4·fs, noverlap = 2·fs, nfft = nperseg; density scaling, constant detrend per segment, one-sided (double all bins except DC and Nyquist), mean over segments. Returns empty arrays if `x.length < nperseg`.
  - `welchCsd(x, y, fs, opts?): { f: Float64Array; pxy: { re: Float64Array; im: Float64Array } }` — same conventions, conj(X)·Y like scipy.

- [ ] **Step 1: Failing tests.** FFT of length-8 impulse is all ones; FFT of a length-256 cosine at bin 10 has magnitude 128 at bins 10 and 246. For every case in `welch.json`: `f` matches exactly (1e-12) and `p` matches within relative 1e-9 of the max of `p`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(dsp): FFT and Welch spectra`.

### Task 5: Butterworth design and zero-phase filtering

**Files:**
- Create: `app/src/dsp/butter.ts`, `app/src/dsp/filtfilt.ts`, `app/src/dsp/filter.test.ts`

**Interfaces:**
- Produces:
  - `butterBandpass(order: number, loHz: number, hiHz: number, fs: number): Sos`
  - `butterLowpass(order: number, cutoffHz: number, fs: number): Sos`
  - `sosFreqResponse(sos: Sos, hz: number, fs: number): number` — magnitude |H|
  - `sosFiltfilt(sos: Sos, x: Float64Array): Float64Array`
  - `tremorBand(sourceFps: number): [number, number]` = `[2, Math.min(20, 0.45 * sourceFps)]`

- [ ] **Step 1: Failing tests.**
  - Band 2–20 at 64 Hz: |H| at 2 Hz and 20 Hz within 0.707 ± 0.01; at 8 Hz > 0.99; at 0.5 Hz and 28 Hz < 0.05.
  - Lowpass 1 Hz: |H(1)| = 0.707 ± 0.01; |H(5)| < 0.01.
  - Each `filter.json` case: TS output matches SciPy within 1e-6 × input RMS on samples from 2 s to (end − 2 s). (Edges may differ slightly.)
  - `tremorBand(30)` → `[2, 13.5]`; `tremorBand(60)` → `[2, 20]`. A 5 Hz sine filtered with `tremorBand(24)` stays finite and keeps ≥ 95% of its RMS.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** The algorithm is not fixed by the signatures, so follow SciPy's digital design:
  1. Analog prototype poles `p_k = exp(iπ(2k + N − 1) / (2N))`, k = 1..N, no zeros, gain 1.
  2. Pre-warp edges: `w = 2·fs·tan(π·f / fs)`.
  3. Lowpass: scale poles by `w`. Bandpass: `w0 = √(w_lo·w_hi)`, `bw = w_hi − w_lo`; each prototype pole p gives two poles `p·bw/2 ± √((p·bw/2)² − w0²)`; add N zeros at 0; gain × bw^N.
  4. Bilinear: `z = (2fs + s) / (2fs − s)` for poles and zeros; zeros at analog infinity map to −1; adjust gain so |H| = 1 at the passband centre (bandpass: at √(lo·hi); lowpass: at DC).
  5. Pair complex-conjugate poles into biquads (each with one zero pair), real coefficients, a0 = 1.
  - `sosFiltfilt`: odd extension of `padlen = 3 × (2 × sections + 1)` samples at each end; forward pass with steady-state initial conditions scaled by the first padded sample (as `scipy.signal.sosfilt_zi`); reverse, filter again the same way; reverse; strip padding.
- [ ] **Step 4:** Run → PASS. Commit `feat(dsp): Butterworth design and zero-phase filtering`.

### Task 6: Spectral metrics

**Files:**
- Create: `app/src/dsp/spectral.ts`, `app/src/dsp/spectral.test.ts`

**Interfaces:**
- Consumes: `welchPsd` (Task 4).
- Produces:
  ```ts
  export interface SpectralMetrics {
    peakHz: number; bandPower: number; rmsAmplitude: number; // rms = sqrt(bandPower), relative units
    regularity: number;            // power within |f − peak| ≤ 1 Hz ÷ power in band, 0–1
    halfPowerBandwidthHz: number;  // contiguous width around the peak where P ≥ Pmax/2, linear-interpolated edges
    spectralEntropy: number;       // −Σ p·ln p / ln(nBins) over band bins, p = P/ΣP; 1 when ΣP = 0
  }
  export function spectralMetrics(x: Float64Array, fs: number, band: [number, number]): SpectralMetrics | null
  ```
  Peak uses Welch with nfft = 1024 and parabolic interpolation over the max bin and its neighbours; the other metrics use the same spectrum. Returns `null` if `x` is shorter than one 4 s window.

- [ ] **Step 1: Failing tests.**
  - For each `metrics.json` case: `peakHz` within 0.01 of SciPy; `regularity` and `spectralEntropy` within 0.01.
  - 60 s sines at 4.0, 5.0, 6.5, 9.2 Hz plus noise SD = 0.2·amp: `peakHz` within ±0.1 Hz of truth (design target).
  - Pure 5 Hz sine: regularity > 0.9, halfPowerBandwidthHz < 1, entropy < 0.3. White noise: regularity < 0.3, entropy > 0.8.
  - **Review focus 5:** all-zero input → no field is NaN, `bandPower` 0, entropy 1, regularity 0.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(dsp): spectral metrics`.

### Task 7: Frequency variability and tremor stability index

**Files:**
- Create: `app/src/dsp/variability.ts`, `app/src/dsp/tsi.ts`, `app/src/dsp/variability.test.ts`, `app/src/dsp/tsi.test.ts`

**Interfaces:**
- Consumes: `spectralMetrics` style peak search (reuse an exported helper `peakInBand(f, p, band): number` from `spectral.ts`; add the export there).
- Produces:
  - `frequencyVariability(x: Float64Array, fs: number, band: [number, number]): { windowPeaksHz: Float64Array; sdHz: number; cv: number } | null` — 4 s windows (256 samples), 1 s step; each window: Hann periodogram, nfft = 1024, `peakInBand`. `null` if fewer than 2 windows.
  - `tremorStabilityIndex(xBandpassed: Float64Array, fs: number): number | null` — upward zero crossings (linear interpolation between samples); per-cycle frequency `f_i = 1 / (t_{i+1} − t_i)`; `Δf_i = f_{i+1} − f_i`; TSI = interquartile range of Δf. `null` with fewer than 10 cycles.

- [ ] **Step 1: Failing tests.**
  - Constant 5 Hz sine, 60 s → `sdHz` < 0.05, TSI < 0.05.
  - `chirpByWindow` alternating 4 Hz and 6 Hz every 4 s, 60 s → `sdHz` > 0.7.
  - Sine whose per-cycle frequency is drawn from N(5, 0.5²) (seeded) → TSI > 0.5.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Before implementing TSI, check the definition against di Biase et al., *Brain* 2017 ("Tremor stability index: a new tool for differential diagnosis in tremor syndromes"). If the paper's definition differs (e.g. filtering, crossing type), implement the paper's version, keep the test thresholds, and note the difference in a comment with the citation.
- [ ] **Step 4:** Implement. Run → PASS. Commit `feat(dsp): frequency variability and TSI`.

### Task 8: Jerk detection

**Files:**
- Create: `app/src/dsp/jerks.ts`, `app/src/dsp/jerks.test.ts`

**Interfaces:**
- Consumes: `butterLowpass`, `sosFiltfilt` (Task 5).
- Produces: `detectJerks(sig: UniformSignal, sourceFps: number): { events: { tS: number; durationMs: number; peakVelocity: number }[]; perMinute: number }`
  - Velocity = central difference × fs of the signal low-passed at `min(20, 0.45 × sourceFps)` Hz (no high-pass, so step-like jerks keep their shape).
  - Threshold = median(|v|) + 5 × median(| |v| − median(|v|) |) over valid samples.
  - An event is a contiguous run of valid samples above threshold; keep it only if its duration < 150 ms. `perMinute` = events ÷ (valid duration in minutes).

- [ ] **Step 1: Failing tests.**
  - 60 s 5 Hz sine (amp 1) + noise SD 0.05 → 0 events.
  - Same with `injectJerks` at 10, 25, 40, 55 s, amp 3, duration 60 ms → exactly 4 events, each `tS` within 0.1 s of the injection time; `perMinute` = 4 ± 0.1.
  - A slow 400 ms step of amp 3 → 0 events (too long to be a jerk).
  - Jerk injected inside a dropped-frame gap → not counted.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(dsp): jerk detection`.

### Task 9: Coherence

**Files:**
- Create: `app/src/dsp/coherence.ts`, `app/src/dsp/coherence.test.ts`

**Interfaces:**
- Consumes: `welchPsd`, `welchCsd` (Task 4).
- Produces: `coherenceAt(x: Float64Array, y: Float64Array, fs: number, hz: number): number | null` — magnitude-squared coherence |Pxy|² / (Pxx·Pyy) at the bin nearest `hz`, nperseg 256, noverlap 128; `null` if shorter than one window or a power is 0.

- [ ] **Step 1: Failing tests.** `metrics.json` coherence cases match SciPy within 0.01. Two signals sharing a 5 Hz sine with independent noise (SD 0.3) → > 0.9. Two independent noise signals, 60 s → < 0.3.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(dsp): spectral coherence`.

### Task 10: Landmarks to signals, and the full pipeline

**Files:**
- Create: `app/src/dsp/landmarks.ts`, `app/src/dsp/analyze.ts`, `app/src/dsp/landmarks.test.ts`, `app/src/dsp/analyze.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces (`landmarks.ts`):
  ```ts
  export interface LandmarkFrame { tS: number; xy: Float32Array | null } // 21 × (x, y) in image-normalised units; null = hand not detected
  export interface HandSignals {
    t: Float64Array;                                       // frame times with a detected hand
    fingers: Record<Finger, { tip: Float64Array; flexionDeg: Float64Array }>;
    wrist: Float64Array;                                   // wrist displacement along its principal axis
    handSize: number;
  }
  export function handSignals(frames: LandmarkFrame[]): HandSignals | null // null if < 2 detected frames
  ```
  - Hand size = median wrist(0)–middle-MCP(9) distance over detected frames. All positions divided by it.
  - Tip signal = (tip − wrist) per frame, projected onto its first principal axis (2×2 covariance eigenvector), mean removed.
  - Flexion angle (degrees): angle between vectors wrist→MCP and MCP→PIP (index 5→6, middle 9→10, ring 13→14, little 17→18); thumb uses 1→2 and 2→3.
  - Wrist signal = wrist position (normalised) projected on its principal axis, mean removed (whole-hand tremor).
- Produces (`analyze.ts`):
  ```ts
  export interface SignalMetrics extends SpectralMetrics {
    band: [number, number]; variability: { sdHz: number; cv: number } | null; tsi: number | null; jerksPerMin: number;
  }
  export interface FlexionMetrics { meanDeg: number; driftDegPerMin: number; tremor: SignalMetrics | null }
  export type Insufficient = { reason: "too_short" | "invalid_missing" | "no_hand" };
  export interface HandMetrics {
    algorithmVersion: string; sourceFps: number; missingFraction: number; valid: boolean;
    fingers: Record<Finger, { tip: SignalMetrics | null; flexion: FlexionMetrics }>;
    wrist: SignalMetrics | null;
    coherence: { pair: [Finger, Finger]; value: number | null }[]; // all pairs among index, middle, ring, little at the middle finger's peak
  }
  export function analyzeHand(frames: LandmarkFrame[]): HandMetrics | Insufficient
  ```
  - Pipeline per signal: `cleanTimestamps` → `resampleUniform` → band-pass `tremorBand(sourceFps)` → `spectralMetrics`, `frequencyVariability`, `tremorStabilityIndex`; `detectJerks` on the resampled (unfiltered) signal.
  - Flexion: `meanDeg` = mean of the 1 Hz low-passed angle; `driftDegPerMin` = least-squares slope of that low-passed angle × 60; `tremor` = the band-pass metrics of the angle.
  - `missingFraction` counts frames with `xy === null` as missing; `valid = missingFraction ≤ 0.10`. If invalid → `{ reason: "invalid_missing" }`.

- [ ] **Step 1: Failing tests** (build frames from a fixed synthetic hand: static landmarks for an open hand, then animate).
  - Middle fingertip oscillating at 5 Hz, amplitude 0.05 hand-lengths along a 30° axis, 30 s at 60 fps → `fingers.middle.tip.peakHz` 5 ± 0.1; `rmsAmplitude` ≈ 0.05/√2 ± 10%; `fingers.index.tip.bandPower` < 1% of the middle's.
  - Static hand with index MCP–PIP at a right angle to wrist–MCP → `fingers.index.flexion.meanDeg` 90 ± 1.
  - Flexion increasing linearly by 6° over 60 s → `driftDegPerMin` 6 ± 0.5.
  - Whole hand translating at 6 Hz → `wrist.peakHz` 6 ± 0.1 and finger tip signals have bandPower < 5% of the wrist's (wrist motion removed).
  - Middle and ring oscillating together at 5 Hz → coherence(middle, ring) > 0.9.
  - **Review focus 1:** same 5 Hz middle-finger input at 24 fps → `peakHz` 5 ± 0.1, band `[2, 10.8]`.
  - **Review focus 4:** 3 s recording → `{ reason: "too_short" }`.
  - 15% of frames `xy: null` → `{ reason: "invalid_missing" }`. All null → `{ reason: "no_hand" }`.
  - Result `algorithmVersion` equals `ALGORITHM_VERSION`; no numeric field anywhere is NaN (walk the object).
- [ ] **Step 2:** Run `npx vitest run src/dsp/landmarks.test.ts src/dsp/analyze.test.ts` → FAIL.
- [ ] **Step 3:** Implement both files.
- [ ] **Step 4:** Run the whole suite `cd app && npm test` → all PASS; `npm run typecheck` → clean. Commit `feat(dsp): landmark signals and hand analysis pipeline`.

### Task 11: Project memory and stage demo

**Files:**
- Modify: `CLAUDE.md`
- Create: `app/scripts/demo-stage1.ts`

- [ ] **Step 1:** `demo-stage1.ts` (run with `npx tsx scripts/demo-stage1.ts`; add `tsx` dev-dep): builds synthetic hands (5 Hz regular; 4↔6 Hz variable with jerks; 24 fps; 15% missing) and prints a compact table of `analyzeHand` results. Run it; output shows expected peaks and the invalid case.
- [ ] **Step 2:** Update `CLAUDE.md`: point to the design doc as the current source of truth (the original Romanian spec is superseded where they differ); add commands (`cd app && npm test`, single test `npx vitest run src/dsp/<file>.test.ts`, `npm run typecheck`, `cd analysis && .venv/bin/pytest`, `.venv/bin/python make_fixtures.py`); the 64 Hz analysis-rate decision and why; the fixtures cross-check pattern; the rule that `ALGORITHM_VERSION` must be bumped whenever a metric's output changes.
- [ ] **Step 3:** Commit `docs: stage 1 commands and decisions in CLAUDE.md`.
- [ ] **Step 4:** Stop. Report results to the founder and ask before starting Stage 2 (camera tracking).
