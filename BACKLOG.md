# Backlog

## Capture lab

- [ ] **Redesign the ghost hand in 3D.** The current one looks crude (founder, 2026-12-11).
- [ ] **Frame timing.** Frames repeat in browsers without requestVideoFrameCallback (`app/src/capture/loop.ts`). Tracking can freeze if the browser's frame counter restarts (`app/src/capture/clock.ts`).

## Measurement

- [ ] **Jerk counter.** `jerksPerMin` read 28-78 a minute on a still photo, so it mostly counts tracking jitter. Do not show it until fixed.
- [ ] **Movement size.** Check it against a known distance; so far only speed is confirmed (metronome, 3 Hz).
- [ ] **Jitter estimate** (`jitterRms`). Checked on one photo only; finds less of the jitter in short steps (about 87% over 10 s, 94% over 30 s); can count jerks or tremor above 6.5 Hz as jitter.
