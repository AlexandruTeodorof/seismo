// What a stored step means: measured or not, and whether it was framed like its reference. Pure: no DOM or database.
import type { HandResult } from "../capture/analyzeSession";
import { sameFraming } from "../capture/framing";
import { handsOf } from "../capture/poses";
import type { HandMetrics } from "../dsp/analyze";
import type { HandLabel } from "../capture/types";
import { referenceKey, type Series, type Step, type StepResult } from "./types";

/** The hand was measured (and not only seen). */
export const isMeasured = (r: HandResult | undefined): r is HandMetrics => !!r && !("reason" in r);

/** The series a scan made at this time belongs to: the latest that started before it, else the first. */
export function seriesAt(series: Series[], at: string): Series | undefined {
  const sorted = [...series].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return sorted.filter((s) => s.startedAt <= at).at(-1) ?? sorted[0];
}

/**
 * Per hand of the step: true when it was framed differently from its reference (or the user said the phone moved),
 * false when the same or when it is the reference, null when it can't be told (not measured, or no reference yet).
 */
export function differentFraming(
  step: Step,
  result: StepResult | undefined,
  series: Series | undefined,
  resultOf: (stepId: string) => StepResult | undefined,
): Partial<Record<HandLabel, boolean | null>> {
  const out: Partial<Record<HandLabel, boolean | null>> = {};
  for (const hand of handsOf(step.hand)) {
    if (step.phoneMoved) {
      out[hand] = true;
      continue;
    }
    const own = result?.hands[hand];
    const refId = series?.reference[referenceKey(step.pose, step.hand, hand)];
    if (refId === step.id) out[hand] = false;
    else {
      const ref = refId ? resultOf(refId)?.hands[hand]?.framing : null;
      out[hand] = own?.framing && isMeasured(own.result) && ref ? !sameFraming(own.framing, ref) : null;
    }
  }
  return out;
}
