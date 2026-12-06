# Stage 1 (signal core): decisions and open issues

Stage 1 was merged into `main` on 2026-12-06 (`bf59065`). This file keeps what the build's scratch notes decided, so later stages and recomputations know why the numbers are what they are. Plan: `docs/superpowers/plans/2026-12-05-stage1-signal-core.md`.

## Decisions (Claude made these on the founder's behalf; each is cheap to revisit)

| # | Decision | Cost if wrong |
|---|---|---|
| R3 | Spectral metrics are computed on the raw resampled input (no band-pass first), with Welch nperseg 256, noverlap 128, nfft 1024, periodic Hann, density scaling, constant detrend. | Numbers differ from other definitions; Python and TS stay consistent. |
| R4 | Band bins are inclusive (lo <= f <= hi). Regularity = power within 1 Hz of the peak / power in the band. Spectral entropy is normalised by ln(number of band bins). | As R3. |
| R5 | Jerk tests use amp 5 / 60 ms jerks and an amp 30 / 400 ms slow step. | Test values only. |
| R8 | Fixture inputs are rounded to 12 significant digits, and stored values are computed from the rounded inputs. | None. |
| R9 | TSI input is band-passed to peak +/- 2 Hz (Butterworth order 3, zero-phase), as in di Biase 2017. If that band is invalid, TSI is null. | TSI values shift; recomputable from stored landmarks. |
| T3 | Resample accuracy tolerance is 5% of amplitude (linear interpolation of 5 Hz at 60 fps has ~3.3% inherent error). | Test values only. |
| T6 | A pure sine's spectral entropy is about 0.40, not near 0 (nfft 1024 zero-padding widens the Hann main lobe). The test threshold is < 0.5. | Entropy is not comparable with literature values; use it only for relative comparisons. |
| T10 | Non-finite or malformed landmark frames count as undetected. `too_short` means fewer than 256 resampled samples. Coherence is measured at the middle fingertip's peak. Gate order: no_hand, bad_timestamps, invalid_missing, low_fps, too_short. | Small behaviour differences. |
| Final | Square coordinates are a caller contract (x multiplied by width/height), not a parameter. | Stage 2 must apply the scaling. |
| Final | `ALGORITHM_VERSION` stays 1.0.0 because no data has been stored yet. Bump it from now on whenever any output changes. | None until data exists. |
| Final | The tremor band uses the effective fps of detected frames. | The band may be slightly narrower than necessary. |
| Gap rule | Only a source interval longer than 2.5 x the median interval is a gap (counted as missing in analyze, flagged invalid in resample). Steady frame skipping is judged by the effective rate (< 20 fps is invalid). | Isolated 1-2 frame drops are interpolated, not flagged, so `missingFraction` understates scattered loss. |
| Setup | 64 Hz analysis rate; `@types/node` rather than a shim; Python venv made with `--without-pip --system-site-packages` on this machine. | Minor. |

## Open issues to carry forward

- **Amplitude attenuation from linear interpolation.** The loss follows sinc^2(f/fps): about 13% at 5 Hz/24 fps and about 32% at 10 Hz/30 fps. Fix before amplitude is shown or trended (Stage 3/4): correct by 1/sinc^2 per frequency, use better interpolation, or only compare scans with the same fps.
- **Jerk sensitivity.** The median + 5 x MAD threshold found 2 of 5 jerks of 3x tremor amplitude / 60 ms in the demo. Revisit with real recordings.
- **Order-3 TSI band-pass has no SciPy fixture.** Add one `filter.json` case.
- **`src/dsp/fixtures.ts` imports `node:fs`.** Move it to a test-only location so the worker bundle stays pure.
- **Absurd timestamp spans.** A span such as milliseconds passed as seconds is rejected as `bad_timestamps`, but very long spans can still make a large allocation in `resampleUniform`. Cap or reject them in the Stage 2 caller.
- **`resampleUniform` needs cleaned input** (strictly increasing timestamps). Its doc comment should say so.

## Deferred minor findings (fine to leave until they matter)

- `bandpass` gain is normalised at the digital sqrt(lo x hi); SciPy uses the bilinear image of the analog centre. The error is about 5e-9 at 2-20/64 Hz and about 1e-5 near Nyquist.
- `sosFiltfilt` padlen lacks SciPy's trailing-zero reduction (odd orders only), and it throws when n <= padlen.
- `spectral.ts` hard-codes nperseg 256 / noverlap 128 instead of deriving them from fs (equal at 64 Hz).
- `welchCsd` with y shorter than x reads undefined; callers must pass equal lengths.
- Frequency variability silently drops windows whose peak is NaN, and its null test exercises only the NaN path.
- Coherence is not clamped to [0, 1].
- The `openHand()` and frame helpers are duplicated in `analyze.test.ts` and `landmarks.test.ts`.
- Jerk times (`tS`) are relative to the first sample; the UI must map them to absolute time.
