// What a stored step means: measured or not, and whether it was framed like its reference. Pure: no DOM or database.
import type { HandResult } from "../capture/analyzeSession";
import { sameFraming } from "../capture/framing";
import { handsOf } from "../capture/poses";
import type { HandMetrics } from "../dsp/analyze";
import type { HandLabel } from "../capture/types";
import type { Series, Step, StepResult } from "./types";

/** The hand was measured (and not only seen). */
export const isMeasured = (r: HandResult | undefined): r is HandMetrics => !!r && !("reason" in r);

/** The series a scan made at this time belongs to: the latest that started before it, else the first. */
export function seriesAt(series: Series[], at: string): Series | undefined {
  const sorted = [...series].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return sorted.filter((s) => s.startedAt <= at).at(-1) ?? sorted[0];
}

/** A stored recording, its result, and the device it was made on. */
export interface Recorded {
  step: Step;
  result: StepResult | undefined;
  deviceId: string;
}

/** How many earlier recordings make the usual framing. Adjustable. */
export const RECENT_FRAMINGS = 5;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * Per hand of the step: true when it was framed differently from the usual framing, false when the same, null when
 * it can't be told (not measured). The usual framing is the median of the last RECENT_FRAMINGS measured recordings
 * of the same pose and hand in earlier scans on the same device (each scan's last try only); with none, it sets it.
 * So a phone that stays in a new place stops being marked after a few scans, and each pose is compared only with
 * itself (rest needs the phone moved). A step from an older scan where the user said "I moved the phone" is always
 * marked, and left out of the usual framing. Series are ignored on purpose: since 2026-12-14 nothing starts a new one (the first scan does).
 */
export function differentFraming(step: Step, result: StepResult | undefined, deviceId: string, all: readonly Recorded[]): Partial<Record<HandLabel, boolean | null>> {
  const out: Partial<Record<HandLabel, boolean | null>> = {};
  for (const hand of handsOf(step.hand)) {
    if (step.phoneMoved) {
      out[hand] = true;
      continue;
    }
    const own = result?.hands[hand];
    if (!own?.framing || !isMeasured(own.result)) {
      out[hand] = null;
      continue;
    }
    const same = (r: Recorded) => r.deviceId === deviceId && r.step.pose === step.pose && r.step.hand === step.hand;
    const earlier = all
      // earlier scans only, and only their last try of this pose (a redone try was often badly framed); never one the
      // user said was made after moving the phone
      .filter((r) => same(r) && r.step.scanId !== step.scanId && !r.step.phoneMoved && r.step.startedAt < step.startedAt)
      .filter((r) => !all.some((o) => same(o) && o.step.scanId === r.step.scanId && o.step.startedAt > r.step.startedAt))
      .flatMap((r) => {
        const o = r.result?.hands[hand];
        return o?.framing && isMeasured(o.result) ? [{ at: r.step.startedAt, framing: o.framing }] : [];
      })
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, RECENT_FRAMINGS);
    out[hand] = earlier.length === 0 ? false : !sameFraming(own.framing, { size: median(earlier.map((e) => e.framing.size)), palm: median(earlier.map((e) => e.framing.palm)) });
  }
  return out;
}

/** Every stored recording of a history, for differentFraming. */
export function recorded(scans: readonly { deviceId: string; steps: readonly (Step & { result?: StepResult })[] }[]): Recorded[] {
  return scans.flatMap((s) => s.steps.map((step) => ({ step, result: step.result, deviceId: s.deviceId })));
}
