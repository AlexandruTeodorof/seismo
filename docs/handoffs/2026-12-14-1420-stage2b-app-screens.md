# Handoff: the app screens, after Stage B (2026-12-14 14:20)

Public copy. Private context is in the gitignored `notes/HANDOFF-2026-12-14-b.md`; read that too if it exists on this machine. Replaces `2026-12-14-1211-stage2b-app-screens.md`.

## Where things are

- Branch: `main`, pushed and live on Vercel (HEAD `d63253d` plus this wrap-up's docs). Every push deploys to production, so ask the founder before each one.
- Tests: 433 pass (`cd app && npm test`); typecheck clean; build OK.

## Read first

1. `CLAUDE.md`: rules and workflow (`/feature-dev:feature-dev`, `/code-review`, Playwright, `main` only, ask before each stage and each push).
2. `docs/stage2-notes.md`, the "scan (Stage B)" entry: every Stage B decision, what was checked, what wasn't.
3. `docs/decisions/2026-12-14-stage2b-app-screens.md`: the founder's decisions, including the phone test (15 to 18).
4. `docs/superpowers/plans/2026-12-14-stage2b-app-screens.md`: Stage C is next.

## Done

- **Stage B** (`8ac9646`): the guided scan. Stored data version 2, `capture/poses.ts` (order, ghost placement, checks), `capture/framing.ts`, `app/scanController.ts` (no DOM), the rating, camera and end-of-scan screens, upright and sideways. `/code-review` found 7 bugs, all fixed with tests.
- **Phone-test fixes** (`51ef4a7`, `d63253d`): the side panel no longer covers the left hand; ghosts sit higher when upright; only the instruction shows while waiting for the hand; the ring and the recording clock count down; arm out and rest stay fingers up (fingers down was tried and dropped).

## Next

1. Wait for the founder's result on the phone for `d63253d` and fix what it shows.
2. Then ask before starting **Stage C** (history: list and details, comment edit, delete, milestones, phone setup changed, backup and reminder, `discardAbandoned` safe in two tabs and then called on load).

## Open

- The simple "in place" check for poses 2 to 4 (`SIMPLE`, `LAYOUT` in `poses.ts`) has not been tuned with a real hand.
- The end-of-scan screen has not been seen with real measured steps.
- Playwright: for an upright picture, force `getUserMedia` to 720 by 1280; otherwise Chromium crops the fake camera to 1280 by 720 and the app lays out as sideways.
- Undecided: the open-source licence; whether to delete the old branch `stage-2-camera-tracking`.
