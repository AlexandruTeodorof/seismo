// One recording step: spoken countdown, recording from t = 0 to durationS, abort handling.
import { cueSchedule, type Lang } from "../capture/cues";
import { Recorder, type Session, type SessionMeta } from "../capture/session";
import type { CapturedFrame } from "../capture/types";

export type AbortReason = NonNullable<SessionMeta["aborted"]>;
/** null = completed (or hit the cap, which the Recorder records itself); "cancelled" = ended before t = 0. */
export type EndReason = AbortReason | "cancelled" | null;

export const END_TEXT: Record<AbortReason | "cancelled", string> = {
  stopped_early: "Stopped early: the step was stopped before its end.",
  hidden: "Aborted: the page was hidden during the step.",
  resized: "Aborted: the video size changed during the step.",
  cap: "Stopped: the recording reached the 10-minute cap.",
  stalled: "Aborted: frames stopped arriving before the end of the step.",
  cancelled: "Cancelled during the countdown; nothing was recorded.",
};

export interface StepHooks {
  cue(text: string, lang: Lang): void;
  /** Called at t = 0, just before the Recorder is created (reset the pipeline here). */
  begin(): void;
  meta(durationS: number): SessionMeta;
  /** Fields known only at the end (measured rates, clock source). */
  endPatch(): Partial<SessionMeta>;
  /** session is null when the step was cancelled before recording started. */
  end(session: Session | null, reason: EndReason): void;
}

export class StepRunner {
  private s: {
    durationS: number;
    lang: Lang;
    t0: number; // performance.now() ms at t = 0
    cues: { atS: number; text: string; fired: boolean }[];
    countdown: string | null;
    recorder: Recorder | null;
    timer: ReturnType<typeof setInterval>;
    wake: WakeLockSentinel | null;
    lastFrameAt: number; // performance.now() ms of the last recorded frame
    lastTS: number; // tS of the last recorded frame (-Infinity before the first)
  } | null = null;

  constructor(private hooks: StepHooks) {}

  get active(): boolean {
    return this.s !== null;
  }

  get recording(): boolean {
    return this.s?.recorder != null;
  }

  /** Text to draw on the overlay during the countdown, else null. */
  get countdown(): string | null {
    return this.s?.countdown ?? null;
  }

  start(durationS: number, lang: Lang): void {
    if (this.s) return;
    const first = cueSchedule(durationS, lang)[0]?.atS ?? 0;
    this.s = {
      durationS,
      lang,
      t0: performance.now() - first * 1000,
      cues: cueSchedule(durationS, lang).map((c) => ({ ...c, fired: false })),
      countdown: null,
      recorder: null,
      timer: setInterval(() => this.tick(), 50),
      wake: null,
      lastFrameAt: 0,
      lastTS: -Infinity,
    };
    this.tick();
  }

  /** Feed every captured frame; ends the step at durationS or when the Recorder is full. */
  onFrame(f: CapturedFrame): void {
    const s = this.s;
    if (!s?.recorder) return;
    s.lastFrameAt = performance.now();
    s.lastTS = f.tS;
    if (f.tS <= s.durationS && s.recorder.push(f) === "full") this.end(null);
    else if (f.tS >= s.durationS) this.end(null);
  }

  /** Ends the step with a reason; abort reasons only apply once recording has begun. */
  stop(reason: AbortReason): void {
    if (this.s) this.end(this.s.recorder ? reason : "cancelled");
  }

  statusText(): string {
    const s = this.s;
    if (!s) return "idle";
    const t = (performance.now() - s.t0) / 1000;
    return s.recorder ? `recording ${Math.min(t, s.durationS).toFixed(1)} / ${s.durationS} s` : `countdown ${(-t).toFixed(1)} s`;
  }

  private tick(): void {
    const s = this.s;
    if (!s) return;
    const t = (performance.now() - s.t0) / 1000;
    for (const c of s.cues) {
      if (!c.fired && t >= c.atS) {
        c.fired = true;
        this.hooks.cue(c.text, s.lang);
        if (c.atS < 0) s.countdown = c.text;
      }
    }
    if (t >= 0 && !s.recorder) this.begin();
    // Normally a frame with tS >= durationS ends the step. Fallback for when frames stop
    // arriving (e.g. a video file ended): end on the wall clock. If the last recorded frame
    // is more than 0.5 s short of durationS the recording is truncated, so flag it "stalled".
    const stalled = performance.now() - Math.max(s.lastFrameAt, s.t0) > 1000;
    if (s.recorder && t >= s.durationS && (stalled || t >= s.durationS + 5)) {
      this.end(s.lastTS < s.durationS - 0.5 ? "stalled" : null);
    }
  }

  private begin(): void {
    const s = this.s!;
    s.countdown = null;
    this.hooks.begin();
    s.recorder = new Recorder(this.hooks.meta(s.durationS));
    navigator.wakeLock
      ?.request("screen")
      .then((lock) => {
        if (this.s === s) s.wake = lock;
        else lock.release().catch(() => {});
      })
      .catch(() => {});
  }

  private end(reason: EndReason): void {
    const s = this.s;
    if (!s) return;
    this.s = null;
    clearInterval(s.timer);
    s.wake?.release().catch(() => {});
    if (!s.recorder) {
      this.hooks.end(null, "cancelled");
      return;
    }
    if (reason === null) {
      for (const c of s.cues) if (!c.fired && c.atS >= 0) this.hooks.cue(c.text, s.lang); // "relax"
    } else if (reason !== "cancelled") {
      s.recorder.abort(reason);
    }
    this.hooks.end(s.recorder.finish(this.hooks.endPatch()), reason);
  }
}
