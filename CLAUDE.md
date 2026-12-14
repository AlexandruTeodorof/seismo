# CLAUDE.md

Guidance for Claude Code (claude.ai/code) in this repository.

## What the app is

**Seismo**: a personal, local-first PWA (TypeScript) that measures finger tremor from the camera (MediaPipe Hand Landmarker) and produces objective metrics a patient brings to their neurologist. Clinical context: right-hand distal dystonic tremor affecting fingers III-V; finger II is the control, the left hand is the asymmetry control.

## Source of truth

`docs/superpowers/specs/2026-12-05-tremor-tracker-design.md` is the current design. The original spec `Specificație aplicație de măsurare a tremorului.md` (Romanian) is superseded wherever they differ. Stage list is design section 11. Stage plans live in `docs/superpowers/plans/`; each finished stage's decisions and open issues go in `docs/stageN-notes.md` (Stage 1: `docs/stage1-notes.md`). `.superpowers/sdd/` is gitignored scratch for builds in progress.

Public repo: https://github.com/AlexandruTeodorof/seismo (`origin`). Never push without the founder asking.

## Hard product rules

- Not a medical device: show measurements and trends only, never diagnosis labels. Interpretation thresholds are advisory and adjustable.
- Data never leaves the device: no account, no server, no database, no telemetry, permanently (founder decision 2026-12-06, design §9b; Supabase/accounts/clinician roles were considered and rejected). Storage is IndexedDB; the neurologist gets a user-made export. No third-party scripts or CDNs at runtime.
- Hosting: static build on Vercel (Root Directory `app`), with a strict CSP in `app/vercel.json`. Never enable Vercel Analytics or Speed Insights.
- No real recordings in git (`.gitignore`); fixtures are synthetic only.
- Gaps are flagged, never invented. More than 10% of expected frames missing (expected = frames plus those missing inside clear gaps longer than 2.5x the median interval; steady frame skipping is judged by the effective rate instead), or an effective rate of detected frames below 20 fps, makes a step invalid.
- Every result carries `ALGORITHM_VERSION` so stored data can be recomputed.

## Workflow

Build one stage at a time, with tests, and ask the founder before starting the next stage. Stage 1 (signal core) is done; Stage 2 is camera tracking; the app screens follow `docs/superpowers/plans/2026-12-14-stage2b-app-screens.md` (Stages A to D built).

- Build with `/feature-dev:feature-dev`, review with `/code-review`, and test in the browser with Playwright.
- Work on `main` only; no feature branches. Commit when the founder says so; never push without asking (pushing `main` deploys to production).

## Layout

```
app/        Vite + TypeScript. app/src/dsp = Stage 1 signal core (public entry: analyzeHand in analyze.ts)
            app/src/capture = Stage 2 camera, MediaPipe landmarker, frame loop, quality, session recording, analysis worker,
                              the four poses (poses.ts: order, ghost placement, checks), framing, the recording step (step.ts)
            app/src/store = saved scans (IndexedDB via Dexie, data version 2), framing marks and the backup file
            app/src/lab = capture lab page (app/lab.html, served at /lab) for device checks
            app/src/ui = design system: seismo.css (brand tokens and classes), parts, icons, ghost hand, RO/EN text
            app/src/app = the app (app/index.html): home, rating, scan (scanController.ts has no DOM), end of scan,
                          history, graphs (trendModel.ts), the neurologist's PDF (report.ts, loaded on demand);
            app/src/design-system = /design-system, which shows every UI part
analysis/   Python (numpy, scipy, pytest): independent SciPy reference; make_fixtures.py writes the fixtures
fixtures/   reference/ = JSON produced by analysis/, read by the TS tests
```

## Commands

TypeScript (from `app/`):
- `cd app && npm install`
- `npm test` (all), `npx vitest run src/dsp/<file>.test.ts` (one file)
- `npm run typecheck`
- `npx tsx scripts/demo-stage1.ts` prints analyzeHand results for synthetic hands
- `npm run dev` (fetches assets, then Vite), `npm run dev:lan` (HTTPS on the LAN, for phone tests), `npm run build`, `npm run preview` (serves dist with the vercel.json headers)
- `npm run assets` downloads the MediaPipe wasm and model into `app/public/mediapipe/` (gitignored, served from our own origin)
- Hosting: Vercel, Root Directory `app`; headers and build settings in `app/vercel.json`

Python (from `analysis/`):
- On this machine ensurepip is unavailable, so the venv was made with `python3 -m venv --without-pip --system-site-packages analysis/.venv` (numpy/scipy come from the system) and pytest was installed into it with the system pip: `pip --python analysis/.venv/bin/python install pytest` (from the repo root). On machines with venv support use the normal `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`.
- `cd analysis && .venv/bin/pytest`
- Regenerate fixtures: `.venv/bin/python make_fixtures.py`

## Architecture decisions

- **Design system first.** Every UI part comes from `app/src/ui` and `seismo.css`, built on `brand/Seismo_Brand_Kit_v1.0`. A new part is added there and shown on `/design-system` before a screen uses it. Brand rules: the right hand is mint and the left hand is ice; amber flags only a recording problem, never a result; fonts are served from our own origin.
- **Fixed 64 Hz analysis rate.** Every signal is resampled to 64 Hz, so a 4 s window is 256 samples (radix-2 FFT, no padding tricks) and all metrics share one time base regardless of camera fps.
- **Band** is 2 to min(20, 0.45 x sourceFps) Hz (a 24 fps camera sees up to 10.8 Hz). sourceFps is the effective rate of detected frames.
- **x, y only.** Never use MediaPipe z. Positions are normalised by hand size (wrist to middle MCP).
- **Square units in.** `LandmarkFrame.xy` must have equal x and y scale: the caller multiplies MediaPipe's normalised x by imageWidth / imageHeight before passing frames (otherwise angles and principal axes are wrong on landscape cameras).
- **TS is cross-checked against independent SciPy fixtures** in `fixtures/reference`. TS tests read the JSON and never call Python.
- **Bump `ALGORITHM_VERSION`** (app/src/dsp/types.ts) whenever any metric's output changes, and regenerate fixtures if the reference changed too.
- **TSI follows di Biase 2017:** the signal is band-passed around the measured peak (peak +/- 2 Hz, order 3, zero-phase) before counting zero crossings.
- **`app/src/dsp` is pure:** no DOM or browser APIs, so it can run in a Web Worker.
