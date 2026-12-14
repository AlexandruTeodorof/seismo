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

- [ ] **Tune the "in place" check for poses 2 to 4.** The size and position limits (`SIMPLE`, `LAYOUT` in `app/src/capture/poses.ts`) are first guesses; adjust them after real-hand tests so recording starts reliably without "Start anyway".
- [ ] **Upright: check the cards during the countdown and the recording.** The cards no longer cover the hand while waiting; check the measuring card (ring, REC) does not cover it either, on the phone.
- [ ] **Jitter estimate and a second fast tremor.** Harmonics (2x, 3x the peak) are no longer counted as jitter (Stage D), but a separate tremor component above 6.5 Hz still is, and lowers the shown movement. Needs a check on a real two-rhythm recording.
- [ ] **PDF on the phone.** Check the share sheet and the file on the iPhone (Brave/Safari) and Android; the first PDF loads about 500 kB (pdf-lib and fonts).
- [ ] **Usual range per milestone.** The founder chose a picked period; a "since the last milestone" shortcut could follow.
- [ ] **Rest on an armrest: ghost and check.** Rest moved to an armchair's armrest (2026-12-14); its ghost (`LAYOUT.rest` in `app/src/capture/poses.ts`) and the simple check were made for a hand on a table. Tune them on the phone.
- [ ] **Phone back button in the history.** It leaves the app instead of going back a screen (no browser history entries yet).
- [ ] **Live guidance back to the usual framing.** Steps are only marked "different framing" afterwards; the old plan guided the hand to within 20% of the series' reference framing during the scan.

- [ ] **Proper ghost drawings for poses 2 to 4** (arm out, rest, fingers pointing). The mockups stretch the fingers-up hand; each pose needs its own drawing (Stage B).

## Tooling

- [ ] **Fix or remove the Codex setup.** `/codex:review` fails: "gpt-5.5 is not supported with a ChatGPT account". `/code-review` replaces it, so fix the model setting or remove the plugin.

