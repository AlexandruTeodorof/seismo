# Stage D: graphs, usual range, the neurologist's PDF, restore

Started and built 2026-12-14 (decisions in `docs/stage2-notes.md`). Part of `2026-12-14-stage2b-app-screens.md` (section D). The founder asked for everything in one go, built from this list. Each task has tests; at the end: `/code-review`, Playwright, the docs, then ask before committing and pushing.

## Founder's answers (2026-12-14)

- **Hands:** both hands on one chart: right in mint, left in ice. One pose and one finger (or the wrist) at a time.
- **Usual range:** built from a period the user picks: last week, last month, last year, or a start and end date. The chart's shown period has the same choices.
- **Neurologist:** a real PDF file, made in the app (Romanian letters included), shared or downloaded like the backup.
- **Delivery:** all of it, from this list.

## Rules that apply

Data stays on the device: the PDF is made in the browser, and libraries are bundled (no CDN). Uncertain numbers are labelled, not hidden. No word says a result is good or bad. Amber marks only recording problems. Every new part goes onto `/design-system` first.

## Tasks

### D1: movement-size fixes (T9), in `app/src/dsp`
1. **Check on real recordings first.** A script (scratch, not committed) runs the 11 December recordings in `notes/` (gitignored) through the current analysis and each fix, and the still-photo recording for jitter.
2. **(b) Filter x and y before combining them.** Band-pass each, then take the main direction from the filtered signals; the same in the SciPy reference (`analysis/tremor_ref.py`), with fixtures regenerated.
3. **(a) Interpolation loss.** Adopted only if it matches the photo check (it overshot by about 15% before); otherwise written down and left out.
4. **Jitter estimate and faster tremor.** Leave out the peak's harmonics (2x and 3x the peak, +/- 1 Hz) when estimating jitter.
5. Bump `ALGORITHM_VERSION`. Old recordings are re-analysed by themselves (`stepsToAnalyse`).

### D2: the trend model (no DOM), `app/src/app/trendModel.ts`
- For a pose and a part (finger or wrist): one point per scan and hand (the scan's last recording of that pose), with time, movement (jitter removed, or the "at most" bound when uncertain), frequency, uncertain, different framing, and device.
- Ratings by scan; milestones by day.
- Periods: last week, last month, last year, all, or start and end dates.
- **Usual range** per hand, from the picked period's measured, certain points on the same device: the median and the middle half (25th to 75th percentile). Fewer than 5 such scans: no band, and a line saying so.

### D3: chart parts, in `app/src/ui`, shown on `/design-system`
- uPlot (npm, bundled into the app, MIT). Styled to the brand: lines 2 px, round joins, grid in Line, axis text in JetBrains Mono, right mint, left ice.
- `trendChart`: movement on a log scale for both hands, the usual-range band per hand, milestones as dashed vertical lines with labels, uncertain points hollow, framing-different points hollow with a ring.
- `ratingChart`: rating 0 to 10 on the same dates and milestones.
- `periodPicker`: week, month, year, all, or two dates.

### D4: the graphs screen, `app/src/app/graphsScreen.ts`
- Home > Graphs, and from the history.
- Pickers: pose, part (thumb to little, wrist), period shown, usual-range period. Defaults: fingers up, middle finger, last month, usual range from the last month.
- Below the charts: the usual range in numbers, and the count of scans.
- Frequency as a second chart, a switch between movement and frequency.

### D5: the neurologist's PDF, `app/src/app/report.ts`
- pdf-lib with fontkit (npm, bundled); Inter and JetBrains Mono embedded (OFL), so Romanian letters print.
- The user picks the period and, if wanted, a milestone to compare before and after; RO or EN follows the app's language.
- Page 1: the period, the scan count, the device; per pose, a table for both hands and every part: frequency median and range, movement median and middle half, number of scans; with a milestone: before and after side by side.
- Then per pose, the movement chart for the middle finger (or the picked part) with milestones and the usual range; the rating chart; the milestone list; comments.
- Footer: algorithm version, how it is measured, "a measurement tool, not a medical device", the limits (relative size, not checked against a known size; uncertain values marked).
- No name unless typed in an optional field.

### D6: restore a backup, `app/src/store/restore.ts`
- Reads the file one line at a time (a stream), checks the counts at the end, and **merges** by id into the store (nothing is deleted; a record already there is kept).
- History > Restore from backup, with a summary ("12 scans, 3 milestones added") and a clear error for a broken file.

### D7: finish
- Docs: `docs/stage2-notes.md`, the decision log, the backlog, this plan marked done.
- `/code-review`, Playwright on the graphs, the PDF and restore, RO and EN.
- Ask the founder before committing and pushing.
