# Decisions: the app screens (2026-12-14)

Decisions the founder made while the scan and history screens were being designed. The plan is in `docs/superpowers/plans/2026-12-14-stage2b-app-screens.md`.

| # | Decision | Instead of | Why |
|---|---|---|---|
| 1 | Every scan records four poses in a fixed order: fingers up, arm out palm down, rest, fingers pointing | One pose (arm out, palm down) | "We will need data from all poses": tremor can change with position |
| 2 | Pose 4 records both hands together by default; one at a time is a choice | Always one hand at a time | The founder's choice; both together is quicker |
| 3 | The user taps record, then recording starts by itself when the hand fits the ghost | Starting with no tap, or a plain countdown | The user stays in control, and the hand is in place when recording starts |
| 4 | Poses 2 to 4 use a simple "in place" check, with "Start anyway" after 10 s | A detailed check for each pose | Only pose 1 has been tested with real recordings; the simple check gets tuned on the first real scans |
| 5 | The live camera picture stays on during the recording | Hiding it while measuring | The founder's choice. Watching the hand might change the tremor; keep that in mind when comparing with older recordings |
| 6 | The camera screen works with the phone upright or on its side | One fixed orientation | The phone normally stays put, but either way must work |
| 7 | "I moved the phone" marks the step as different framing and doesn't split the series | Starting a new series | Keeps the data together; "Phone setup changed" on the history screen still starts a new series |
| 8 | Poses can be skipped, with a mark | Every pose required | A hard day shouldn't lose the whole scan |
| 9 | Ghost hand style A: glass, one continuous shape; white while waiting, then mint (right) or ice (left) | Solid 3D or outline styles; separate finger shapes | The founder picked A and disliked separate pieces |
| 10 | Every UI part comes from a design system built on the brand kit, shown at `/design-system`; new parts go there first | Styling each screen on its own | One consistent look, and parts are reused |
| 11 | The history screen includes milestones, editing and deleting scans, and phone setup changes. The graphs are in scope too | A minimal history list first | The founder wants the full tool |
| 12 | No deadline: build each stage properly | Cutting scope to meet fixed dates | Quality matters more than dates |
| 13 | Review with `/code-review`; work on `main` only, with no feature branches | `/codex:review`; a branch per stage | Codex failed with a model the account can't use; one branch is simpler |
| 14 | The brand kit (`brand/`) is committed to the repo | Keeping it local | The app's look comes from it, and it can be rebuilt from `brand/build` |

## Stage B and the first phone test (later the same day)

| # | Decision | Instead of | Why |
|---|---|---|---|
| 15 | Ghosts are lined up as the camera shows the hand (the mirrored picture the user sees) | Drawing the pose as it looks from the user's side | The user matches their hand on screen to the ghost |
| 16 | Arm out and rest keep the ghost fingers up, palm side drawn | Fingers down, back of the hand (tried on the phone) | The founder tried both on the phone and preferred fingers up |
| 17 | While waiting for the hand, only the short instruction shows; the pose description is hidden | Showing both cards | On the phone the cards covered the hand: the left hand when sideways, the palm when upright |
| 18 | Push to production to test on the phone, one push at a time, each one asked for | Testing only on the computer | A real hand and a real phone are the only real test; each push still needs the founder's OK |
| 19 | Upright, the instructions sit at the top and the ghosts in the middle of the screen | Instructions at the bottom, ghosts high | The founder's second phone test: the hand belongs in the middle |
| 20 | The tracking lines show while the hand is lined up, and hide while recording | No lines in the app (only in the lab) | The founder wants to see that tracking works |
| 21 | The design system page is reached only by its address, with no link on home | A link on the home screen | Only the founder uses it |
| 22 | A scan's details show each finger's frequency (Hz) and movement (% of hand size), movement labelled as not yet checked against a known size | Only measured, skipped or gaps until the graphs | Measure everything; label uncertain numbers rather than hide them |
| 23 | Milestones are added and edited on the history screen, shown as dated rows between the scans | A separate milestones screen | One place to see scans and what happened around them |
| 24 | Pose order: fingers up, arm out, fingers pointing, then rest last | Rest third, before fingers pointing | Rest needs the phone moved to see the hand on an armrest; doing it last moves the phone once |
| 25 | Rest: forearm and hand loose on an armchair's armrest | Hand lying on a table | On a surface the tremor showed but looked very small (founder's tests) |
| 26 | No "Phone setup changed" button; framing is compared with the last 5 measured recordings of the same pose and hand on the same device | A button that starts a new series, and a fixed first reference | Moving the phone barely changes the numbers (movement is in hand sizes); the rolling comparison adapts by itself after a lasting move and still marks a one-off odd angle |
| 27 | No "I moved the phone" button in the scan | Marking the steps after a move by hand | The automatic framing check covers it, and a press at the wrong moment marked recordings wrongly (for example before rest) |

Choices Claude made in Stage B that the founder can still change (details in `docs/stage2-notes.md`): "I moved the phone" marks the rest of the scan too and can be undone; skipping is per recording; stop and redo keeps the stopped recording; the end-of-scan screen shows each recording's state but no numbers yet; steps are marked as different framing afterwards, with no live guidance to the earlier framing.
| 28 | Scan details show all five fingers and the wrist; the thumb is "less certain" in fingers pointing and rest | Only index to little, with the index labelled "control" | The app will be used by others, whose tremor may be in the thumb or the whole wrist; the thumb is often partly hidden in those two poses |
| 29 | Scan details show movement with tracking jitter taken out, and label a row "uncertain" when jitter is at least half of it | The raw size, unlabelled | Matches the lab; a tiny tremor's numbers are mostly the tracker's own noise, and uncertain numbers are labelled, not hidden |
| 30 | Movement-size fixes: shaking direction from the band-passed signal; resampling loss corrected for the tremor only; harmonics not counted as jitter (algorithm 1.6.0) | Correcting the whole spectrum (overshot the photo check by 15%) | Captures tremor a slow drift used to hide; recovers 13 to 19% lost at 6 Hz; keeps the jitter estimate as checked on the photo |
| 31 | Graphs: both hands on one chart, one pose and one part at a time, movement on a log scale, rating below on the same dates | One hand at a time | Founder's choice: the other hand is the control |
| 32 | Usual range from a period the user picks (week, month, year, all, or dates): median and middle half of certain scans on the latest phone, at least 5 | A fixed rolling window; before the last milestone | Founder's choice; the middle half is robust to a few odd scans |
| 33 | The neurologist gets a real PDF, made on the phone (pdf-lib, the app's own fonts), with an optional before/after split at a milestone | Screen only; the browser's print | Founder's choice; data still never leaves the phone unless the user shares the file |
| 34 | Restore merges: adds what is missing, never changes or deletes; the file is checked whole before anything is written | Replace everything | Safe on a phone that already has scans |
