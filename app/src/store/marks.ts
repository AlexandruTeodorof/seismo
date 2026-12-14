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
  const index = indexOf(all);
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
    // earlier scans only, and only their last try of this pose (a redone try was often badly framed); never one the
    // user said was made after moving the phone; newest first, up to RECENT_FRAMINGS
    const tries = index.get(keyOf(deviceId, step)) ?? [];
    const earlier: { size: number; palm: number }[] = [];
    for (let i = tries.length - 1; i >= 0 && earlier.length < RECENT_FRAMINGS; i--) {
      const r = tries[i]!;
      if (r.step.startedAt >= step.startedAt || r.step.scanId === step.scanId || r.step.phoneMoved) continue;
      const o = r.result?.hands[hand];
      if (o?.framing && isMeasured(o.result)) earlier.push(o.framing);
    }
    out[hand] = earlier.length === 0 ? false : !sameFraming(own.framing, { size: median(earlier.map((e) => e.size)), palm: median(earlier.map((e) => e.palm)) });
  }
  return out;
}

const keyOf = (deviceId: string, step: Pick<Step, "pose" | "hand">) => `${deviceId}|${step.pose}|${step.hand}`;

/**
 * Each scan's last try per device, pose and step hand, oldest first: built once per list of recordings, so a history
 * of a year is not searched again for every point of a graph or a PDF.
 */
const indexes = new WeakMap<readonly Recorded[], Map<string, Recorded[]>>();
function indexOf(all: readonly Recorded[]): Map<string, Recorded[]> {
  let index = indexes.get(all);
  if (index) return index;
  const last = new Map<string, Recorded>(); // key + scan -> its last try
  for (const r of all) {
    const k = `${keyOf(r.deviceId, r.step)}|${r.step.scanId}`;
    const was = last.get(k);
    if (!was || r.step.startedAt > was.step.startedAt) last.set(k, r);
  }
  index = new Map();
  for (const r of last.values()) {
    const k = keyOf(r.deviceId, r.step);
    if (!index.has(k)) index.set(k, []);
    index.get(k)!.push(r);
  }
  for (const list of index.values()) list.sort((a, b) => a.step.startedAt.localeCompare(b.step.startedAt));
  indexes.set(all, index);
  return index;
}

type Scans = readonly { deviceId: string; steps: readonly (Step & { result?: StepResult })[] }[];
const recordedOf = new WeakMap<Scans, Recorded[]>();

/** Every stored recording of a history, for differentFraming; the same list for the same scans, so its index is reused. */
export function recorded(scans: Scans): Recorded[] {
  let all = recordedOf.get(scans);
  if (!all) {
    all = scans.flatMap((s) => s.steps.map((step) => ({ step, result: step.result, deviceId: s.deviceId })));
    recordedOf.set(scans, all);
  }
  return all;
}
