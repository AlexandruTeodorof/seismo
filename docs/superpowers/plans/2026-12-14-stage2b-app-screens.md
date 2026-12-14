# Stage 2b: the app screens

Approved by the founder on 2026-12-14. This continues the baseline release plan (kept outside the repo), and replaces its single pose and its dates. There is no deadline: each stage is built properly, with tests, a `/code-review`, Playwright checks in the browser, and a commit on `main` (no other branches). Ask the founder before starting each stage.

Mockups: the design canvas "Seismo scan screens" (founder's Claude account). Brand: `brand/Seismo_Brand_Kit_v1.0`.

## Decisions (2026-12-14)

- **Four poses** every scan, always in this order: fingers up, arm out palm down, fingers pointing, rest (changed 2026-12-14: rest moved last, on an armchair's armrest). Fingers up, arm out and rest are recorded right hand, then left. Fingers pointing records both hands together by default, or one at a time if chosen.
- **Start:** the user taps record, then recording starts by itself once the hand fits the ghost. Pose 1 uses the full pose check. Poses 2 to 4 use a simple check (the hand or hands fully in view, about the right size, near the ghost, held 1 s), with "Start anyway" after 10 s.
- **The live camera picture stays on** during recording (this replaces the plan's "hide the picture while measuring").
- **Phone upright or on its side:** the camera screen and its overlays fit both.
- **Ghost hand:** style A, glass, one continuous shape; white while waiting, then mint (right) or ice (left) when the hand is in place; mirrored for the left hand.
- **Framing** is checked by itself against recent scans of the same pose and hand. "I moved the phone" and "Phone setup changed" were both dropped (2026-12-14).
- **Poses can be skipped**, with a mark.
- **Design system:** every UI part comes from `app/src/ui` and `seismo.css`, built on the brand kit. The `/design-system` page shows every part; a new part is added there first.

## Stages

### A: design system and app shell (done, `6ad3d54`)
- `app/src/ui/seismo.css`: brand tokens and component classes. Fonts are self-hosted in `app/public/fonts`, with their licences.
- `app/src/ui`: DOM helper; icons (the kit's 20); wordmark; buttons, badges, record button, progress dots, marks, countdown ring, segmented choice, rating scale, text field; the ghost hand (SVG, glass); the RO/EN dictionary with a language switch.
- Pages: `index.html` becomes the app shell, the lab moves to `lab.html`, and `design-system.html` shows every part. The Vite build lists all three.
- PWA: `manifest.webmanifest` and the kit's web icons.
- Lab: hand colours become mint and ice, and the live picture stays on during a guided recording.

### B: the scan (done; decisions in `docs/stage2-notes.md`)
- Stored data version 2: each step stores its pose, its hand (left, right or both), the phone's orientation, and marks for different framing, phone moved and skipped. Framing references are kept per pose and hand.
- `capture/poses.ts`: the ghost placement and the "in place" check for each pose.
- A scan controller with no DOM, tested on its own: rating, then 7 or 8 steps; each step goes ready, waiting for the hand, countdown, recording, save, analyse. It also handles skip and redo.
- Screens built from the Stage A parts, upright and sideways.

### C: history (done; decisions in `docs/stage2-notes.md`)
- The scan list and each scan's details; editing a comment; deleting a scan after a confirmation.
- Milestones, and backup with a reminder after 7 days. ("Phone setup changed" was dropped.)
- `discardAbandoned` made safe when the app is open in two tabs.

### D: graphs (built; plan `2026-12-14-stage-d-graphs.md`, decisions in `docs/stage2-notes.md`)
- Movement size and rating on shared dates, with milestones as lines.
- A pose, hand and finger selector, the usual range, and the data table for the neurologist.
- Backup restore that reads the file one line at a time.
- Uses uPlot, self-hosted, styled to the brand's chart style.
- The amplitude fixes (T9) come first.
