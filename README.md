# Seismo

**A seismograph for your hand.** Seismo is a web app that measures hand and finger tremor with your phone or computer camera and tracks it across scans and days. You can bring your neurologist numbers and trends instead of "I think it's better".

> **Not a medical device.** Seismo shows measurements and trends. It never gives a diagnosis, names a tremor type or suggests treatment. Your neurologist remains the source of truth.

Available in Romanian and English.

## Why it exists

People judge whether a treatment worked by how they feel, and feeling is easily shifted by expectation. Seismo replaces "it feels better" with a measurement. It also asks how you feel **before** it shows any numbers, so it can point out when the measurements and your own impression have disagreed for several days. That disagreement is worth mentioning at your next visit.

## How it works

1. **A guided scan.** Prop up your phone or use your webcam, pick a quick check (about 3 minutes) or a full assessment (about 15 minutes), and follow the on-screen and spoken steps. The steps mirror a neurologist's exam: hands at rest, arms held out, finger-to-nose and, in the full assessment, counting, holding a weight, a metronome task and more. You never have to remember how to do it.
2. **Rate yourself first.** Score your tremor from 0 to 10 and add tags (stress, caffeine, poor sleep, medication) and a note.
3. **Measurement.** MediaPipe Hand Landmarker tracks 21 points on each hand from the live camera. Seismo then computes, per hand and per finger:
   - tremor frequency (Hz);
   - a relative amplitude;
   - regularity, measured as spectral concentration and the tremor stability index;
   - frequency variability;
   - jerks per minute;
   - finger flexion posture;
   - coordination between fingers;
   - left/right differences.
4. **Results and history.** Each result is compared with your own normal variation: within normal variation, lower than usual or higher than usual. A timeline shows your scans, tags and dated events (for example "Botox injection"). A trend chart puts the measurements next to your self-ratings.
5. **Compare across days.** Pick two sets of scans, such as before and after an event, two date ranges, or tagged against untagged. Seismo shows the change per condition and per finger and labels it against normal variation. Sets too small to judge are marked "not enough data".
6. **For your neurologist.** You choose what to share and when:
   - a one-page PDF report (Romanian or English);
   - short clips cropped to your hands;
   - the raw measurement file.

   Nothing is ever sent for you.

## Your data: where it lives and how it is protected

**Everything stays on your device.** There are no accounts, no server, no database in the cloud, no analytics and no tracking. This is a permanent design decision, not a missing feature.

- **Storage:** your scans, measurements, ratings, notes and events live in your browser's built-in database (IndexedDB). Comparisons and trends work from this data, offline.
- **Who can read it:**
  - Other websites and apps can't, because the browser walls Seismo's data off from everything else.
  - On an iPhone, it's protected by the phone's encryption and unreadable while the phone is locked. On a computer, it's protected only if disk encryption (BitLocker or FileVault) is turned on.
  - Anyone who uses your **unlocked** device and browser can read it. Seismo doesn't add its own password.
- **Seismo's own code:** it loads no third-party scripts, fonts or services. The tracking model runs from Seismo's own files. A strict security policy blocks anything else.
- **Hosting:** the app is served from Vercel over HTTPS, which the camera requires. Vercel only delivers the app's files; your measurements never reach it. Like any website host, it sees ordinary request logs (IP address, time, page).

### The real risk is losing data, so:

- **On iPhone, add Seismo to your Home Screen** (Share → Add to Home Screen). Safari erases website data after 7 days without a visit, but not for Home Screen apps.
- **Make backups.** Seismo reminds you to export a backup file now and then. Clearing your browsing data, deleting the app or losing the device erases everything not backed up.
- **One browser, one copy.** Safari and Brave on the same iPhone keep separate data, and so do your phone and your computer. Use the backup file to move or merge your history. Comparisons only use scans from the same device and camera framing, so the numbers stay comparable.

## Devices and browsers

Seismo works in current Chrome, Edge, Brave and Firefox on a computer, Safari and Brave on iPhone, and Chrome on Android. The main test device is an iPhone 17. The front camera is used by default, so you can see the guidance while you record.

## Status and roadmap

| Stage | What | Status |
|---|---|---|
| 1 | Signal core: TypeScript signal processing, cross-checked against an independent SciPy reference | Done |
| 2 | Camera tracking: live camera, hand overlay, quality indicator, frame-rate measurement, landmark export, Vercel hosting | Built; device checks pending ([plan](docs/superpowers/plans/2026-12-06-stage2-camera-tracking.md), [notes](docs/stage2-notes.md)) |
| 3 | Quick check end to end: first run, self-rating, guided steps, on-device storage, results, history, Romanian and English | |
| 4 | Trends, Compare view, normal-variation band, discrepancy notice, PDF report, clips, backup | |
| 5 | Full assessment: remaining tasks, metronome, observations | |
| 6 | Optional modes: size calibration with a card, phone motion-sensor add-on | |
| 7 | App Store / Google Play wrapper (Capacitor), if chosen | |

Design (source of truth): [`docs/superpowers/specs/2026-12-05-tremor-tracker-design.md`](docs/superpowers/specs/2026-12-05-tremor-tracker-design.md). Stage 1 decisions and open issues: [`docs/stage1-notes.md`](docs/stage1-notes.md). Research behind the protocol: [`reports/Clinical tremor recording protocol.md`](reports/Clinical%20tremor%20recording%20protocol.md).

## How the numbers are kept honest

- Every signal is resampled to a fixed 64 Hz. Missing frames are flagged, never filled in.
- A step is marked invalid when more than 10% of frames are missing or the camera delivers fewer than 20 tracked frames per second. It is not quietly analysed anyway.
- Only the 2-D image position is used (MediaPipe's depth estimate is too noisy). Positions are scaled by hand size.
- Amplitude is a relative index unless calibrated. Comparisons are limited to the same device and framing.
- Every result stores the algorithm version, so old scans can be recomputed when the method improves.
- The TypeScript code is tested against synthetic signals with known answers, and against an independent Python/SciPy implementation.

## Development

Requirements: Node 24+ and Python 3 with numpy and scipy.

```sh
cd app
npm install
npm test                          # unit tests (Vitest)
npm run typecheck
npx tsx scripts/demo-stage1.ts    # analyse synthetic hands
```

Python reference (in `analysis/`):

```sh
cd analysis
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/pytest
.venv/bin/python make_fixtures.py   # regenerate fixtures/reference
```

Layout:

```
app/        Vite + TypeScript web app; app/src/dsp is the pure signal core (runs in a Web Worker)
analysis/   Python/SciPy reference implementation and fixture generator
fixtures/   synthetic reference data shared by both
docs/       design, plans and per-stage notes
reports/, research_notes/   clinical research behind the recording protocol
```

Real recordings are never committed. Test data is synthetic only.
