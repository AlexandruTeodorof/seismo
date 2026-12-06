# Seismo

A seismograph for your hand. Seismo is a local-first web app (PWA) that measures hand and finger tremor from the device camera and tracks objective metrics over time (frequency, regularity, stability, jerks, left/right asymmetry), so you can bring numbers to your neurologist instead of "I think it's better".

**Not a medical device.** Seismo shows measurements and trends, never a diagnosis. Your data never leaves your device: there is no account, no server and no telemetry; export is manual.

Romanian and English.

## Status

- Stage 1, the signal core (TypeScript DSP, cross-checked against an independent SciPy reference): done.
- Stage 2, camera tracking with MediaPipe Hand Landmarker: in planning.

Design: [`docs/superpowers/specs/2026-12-05-tremor-tracker-design.md`](docs/superpowers/specs/2026-12-05-tremor-tracker-design.md). Stage 1 decisions: [`docs/stage1-notes.md`](docs/stage1-notes.md).

## Develop

```sh
cd app && npm install
npm test
npm run typecheck
npx tsx scripts/demo-stage1.ts   # analyse synthetic hands
```

The Python reference lives in `analysis/` (numpy, scipy, pytest): `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/pytest`.
