# Handoff: the app screens, after Stage A (2026-12-14 12:11)

Public copy. Private context (measurements, appointment details) is in the gitignored `notes/HANDOFF-2026-12-14.md`; read that too if it exists on this machine.

## Where things are

- Branch: `main`, HEAD `6ad3d54`. **Not pushed:** 37 commits ahead of `origin/main`. Pushing deploys to production on Vercel, so ask first.
- The old branch `stage-2-camera-tracking` is fully merged and no longer used. It still exists locally and on GitHub.
- Tests: 359 pass (`cd app && npm test`); typecheck clean; build OK.

## Read first

1. `CLAUDE.md`: rules, including the workflow (`/feature-dev:feature-dev`, `/code-review`, Playwright, `main` only, ask before each stage and each push).
2. `docs/superpowers/plans/2026-12-14-stage2b-app-screens.md`: Stages A to D.
3. `docs/decisions/2026-12-14-stage2b-app-screens.md`: what the founder decided and why.
4. Mockups: the design canvas "Seismo scan screens" in the founder's Claude account (pages "Screens" and "Design system").

## Done

- **Stage A** (`6ad3d54`): the design system in `app/src/ui`, the app shell at `/`, `/design-system`, the lab moved to `/lab`, a PWA manifest, self-hosted fonts and icons. The lab draws hands mint and ice, and keeps the live picture on during a guided recording.
- **Brand kit** (`2ee33c4`): `brand/`.

## Next: Stage B, the scan (ask the founder before starting)

1. Stored data version 2: each step gets its pose, its hand (`left`, `right` or `both`), its orientation, and marks for different framing, phone moved and skipped. Framing references are kept per pose and hand. This is a Dexie version bump; no real scans are stored yet.
2. `capture/poses.ts`: the ghost placement for each pose, using `GHOST_SVG` in `app/src/ui/ghostHand.ts` to line the drawing up with the wrist and hand size that `checkPose` expects, and the simple "in place" check for poses 2 to 4.
3. A scan controller with no DOM, tested on its own: rating, then 7 or 8 steps; each step goes ready, waiting, countdown, recording, save, analyse. It also handles skip, redo and moved phone.
4. Screens built only from `app/src/ui` parts, upright and sideways. Any new part goes on `/design-system` first.

## Open

- Not checked on a real phone: the lab's guided recording with the live picture on.
- The pose pictures for poses 2 to 4 in the mockups are stretched copies of the pose 1 hand; they need proper drawings in Stage B.
- Codex isn't usable (its model setting); `/code-review` replaces it.
- Undecided: when to push `main`; the open-source licence; whether to delete the old branch.
