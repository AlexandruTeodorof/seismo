# Backlog

## Capture lab

- [ ] **Check the live picture during a guided recording on the iPhone.** Since 2026-12-14 the lab keeps the camera picture on while recording with the ghost; not yet tried with a real hand.

- [ ] **Redesign the ghost hand in 3D.** The current one looks crude (founder, 2026-12-11).
- [ ] **Frame timing.** Frames repeat in browsers without requestVideoFrameCallback (`app/src/capture/loop.ts`).

## Measurement

- [ ] **Jerk counter.** `jerksPerMin` read 28-78 a minute on a still photo, so it mostly counts tracking jitter. Do not show it until fixed.
- [ ] **Movement size.** Check it against a known distance; so far only speed is confirmed (metronome, 3 Hz).
- [ ] **Jitter estimate** (`jitterRms`). Checked on one photo only; finds less of the jitter in short steps (about 87% over 10 s, 94% over 30 s); can count jerks or tremor above 6.5 Hz as jitter.

## App screens

- [ ] **Proper ghost drawings for poses 2 to 4** (arm out, rest, fingers pointing). The mockups stretch the fingers-up hand; each pose needs its own drawing (Stage B).

## Tooling

- [ ] **Fix or remove the Codex setup.** `/codex:review` fails: "gpt-5.5 is not supported with a ChatGPT account". `/code-review` replaces it, so fix the model setting or remove the plugin.

