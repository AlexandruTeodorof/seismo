// One scan, after the rating: 7 or 8 steps, each ready, waiting for the hand, countdown, recording, then saved and
// analysed in the background. Also skip, redo, "I moved the phone" and interruptions. No DOM: the screen shows view().
import type { SessionAnalysis } from "../capture/analyzeSession";
import type { Lang } from "../capture/cues";
import { HandWatch } from "../capture/follow";
import type { GuideHint } from "../capture/ghost";
import { labelFrame } from "../capture/hands";
import { handsOf, orientationOf, planSteps, poseGuide, type PlannedStep, type Pointing, type PoseGuide } from "../capture/poses";
import type { Session, SessionMeta } from "../capture/session";
import { StepRunner, type AbortReason } from "../capture/step";
import type { HandLabel, RecordedFrame } from "../capture/types";
import { finishStep } from "../store/steps";
import type { Store } from "../store/store";
import type { Step, StepResult } from "../store/types";

export type Phase = "ready" | "waiting" | "countdown" | "recording" | "done";

/** What became of a step's last try. */
export type Outcome =
  | { kind: "skipped" }
  | { kind: "saving"; complete: boolean }
  | { kind: "saved"; complete: boolean; step: Step; hands: StepResult["hands"] | null } // null: analysed later
  | { kind: "not_saved"; complete: boolean; session: Session; error: unknown };

/** Why the try before this one stopped; the same step is then ready again. */
export type Interruption = AbortReason;

export interface ScanDeps {
  store: Pick<Store, "saveStep" | "saveResult" | "skipStep">;
  analyse(s: Session): Promise<SessionAnalysis>;
  cue(text: string, lang: Lang): void;
  lang(): Lang;
  /** The recording's metadata from the camera, without guide and viewMode. */
  meta(durationS: number): SessionMeta;
  /** Fields known only at the end (measured rates, clock source, the picture's size when recording began). */
  endPatch(): Partial<SessionMeta>;
  /** Restarts the frame clock at t = 0. */
  resetTracking(): void;
  inputMirrored: boolean;
  nowS(): number; // on the same clock as performance.now()
}

export interface ScanView {
  phase: Phase;
  index: number;
  steps: readonly PlannedStep[];
  step: PlannedStep;
  hint: { hint: GuideHint; hand: HandLabel } | null; // while waiting, or the hand lost while recording
  matched: boolean;
  canForce: boolean;
  countdown: string | null;
  elapsedS: number | null;
  durationS: number;
  phoneMoved: boolean;
  outcomes: readonly (Outcome | undefined)[];
  interruption: Interruption | null;
  lastTry: number | null; // the step whose recording ended last, for "the last recording was not measured"
}

const isDone = (o: Outcome | undefined) => o?.kind === "skipped" || (o !== undefined && o.complete);

export class ScanController {
  readonly steps: readonly PlannedStep[];
  private phase: Phase = "ready";
  private index = 0;
  private outcomes: (Outcome | undefined)[];
  private guide: PoseGuide | null = null;
  private guideState: { hint: GuideHint; hand: HandLabel; matched: boolean } | null = null;
  private watches: HandWatch[] = [];
  private lost: HandLabel | null = null;
  private phoneMoved = false;
  private interruption: Interruption | null = null;
  private lastTry: number | null = null;
  private shownSecond = -1;
  private orientation: "portrait" | "landscape" = "portrait";
  private readonly runner: StepRunner;
  private pending: Promise<unknown>[] = [];

  constructor(
    readonly scanId: string,
    readonly durationS: number,
    pointing: Pointing,
    private deps: ScanDeps,
    private onChange: () => void = () => {},
  ) {
    this.steps = planSteps(pointing);
    this.outcomes = this.steps.map(() => undefined);
    this.runner = new StepRunner({
      cue: (text, lang) => {
        this.deps.cue(text, lang);
        this.onChange();
      },
      begin: () => {
        this.deps.resetTracking();
        this.phase = "recording";
        this.shownSecond = -1;
        this.watches = handsOf(this.current.hand).map((h) => new HandWatch(h, this.deps.inputMirrored));
        this.onChange();
      },
      meta: (durationS) => ({
        ...this.deps.meta(durationS),
        viewMode: "mirror",
        guide: this.current.hand === "both" ? undefined : this.current.hand,
      }),
      endPatch: () => this.deps.endPatch(),
      end: (session, reason) => this.ended(session, reason),
    });
  }

  private get current(): PlannedStep {
    return this.steps[this.index]!;
  }

  view(): ScanView {
    const waiting = this.phase === "waiting" && this.guideState;
    return {
      phase: this.phase,
      index: this.index,
      steps: this.steps,
      step: this.current,
      hint: waiting ? { hint: this.guideState!.hint, hand: this.guideState!.hand } : this.lost ? { hint: "lost", hand: this.lost } : null,
      matched: this.phase === "waiting" ? !!this.guideState?.matched : this.phase === "countdown" || this.phase === "recording",
      canForce: this.phase === "waiting" && !!this.guide?.canForce(this.deps.nowS()),
      countdown: this.runner.countdown,
      elapsedS: this.runner.elapsedS,
      durationS: this.durationS,
      phoneMoved: this.phoneMoved,
      outcomes: this.outcomes,
      interruption: this.interruption,
      lastTry: this.lastTry,
    };
  }

  /** Saves and analyses still running; for tests and for leaving the page. */
  settled(): Promise<unknown> {
    return Promise.allSettled(this.pending);
  }

  // ---- what the user does ----

  /** Start recording: wait for the hand to fit the ghost on a picture this size. */
  record(w: number, h: number): void {
    if (this.phase !== "ready" || !(w > 0 && h > 0)) return;
    this.interruption = null;
    this.orientation = orientationOf(w, h);
    this.guide = poseGuide(this.current, w, h, this.deps.nowS());
    this.guideState = null;
    this.phase = "waiting";
    this.onChange();
  }

  /** "Start anyway": record without the hand on the ghost. */
  force(): void {
    if (this.phase === "waiting" && this.guide?.canForce(this.deps.nowS())) this.startCountdown();
  }

  /** Back to ready: while waiting for the hand, or during the countdown (nothing is recorded). */
  cancel(): void {
    if (this.phase === "waiting") this.toReady();
    else if (this.phase === "countdown") this.runner.stop("stopped_early"); // ends as "cancelled"
  }

  /** Stop the recording and do it again. What was recorded is still saved, marked stopped early. */
  stopAndRedo(): void {
    if (this.phase === "recording") this.runner.stop("stopped_early");
  }

  /** The camera stopped, the page was hidden or the picture changed size. */
  interrupt(reason: Exclude<AbortReason, "cap" | "stopped_early">): void {
    if (this.phase === "waiting") {
      this.interruption = reason;
      this.toReady();
    } else if (this.phase === "countdown" || this.phase === "recording") {
      this.interruption = reason;
      this.runner.stop(reason);
    }
  }

  /** Don't record this step. */
  skip(): void {
    if (this.phase !== "ready" && this.phase !== "waiting") return;
    const { pose, hand } = this.current;
    this.track(this.deps.store.skipStep(this.scanId, pose, hand));
    this.outcomes[this.index] = { kind: "skipped" };
    this.next();
  }

  /** "I moved the phone": this step and the rest of the scan are marked different framing. Pressed again, undone. */
  togglePhoneMoved(): void {
    if (this.phase === "recording" || this.phase === "done") return;
    this.phoneMoved = !this.phoneMoved;
    this.onChange();
  }

  /** Do an earlier (or skipped) step again; the scan then goes on with the steps not done yet. */
  redo(index: number): void {
    if ((this.phase !== "ready" && this.phase !== "done") || !this.steps[index]) return;
    this.interruption = null;
    this.index = index;
    this.toReady();
  }

  /** End the scan now; steps not done stay not recorded. */
  finish(): void {
    const active = this.phase === "countdown" || this.phase === "recording";
    this.guide = null;
    this.phase = "done";
    if (active) this.runner.stop("stopped_early"); // what was recorded is still saved
    this.onChange();
  }

  // ---- the camera ----

  onFrame(f: RecordedFrame, w: number, h: number): void {
    const aspect = w / h;
    if (this.phase === "countdown" || this.phase === "recording") {
      this.runner.onFrame(f);
      if (this.phase === "recording") {
        const lostFlags = this.watches.map((watch) => watch.update(f, aspect)); // every watch sees every frame
        const i = lostFlags.indexOf(true);
        const hand = i === -1 ? null : handsOf(this.current.hand)[i]!;
        const second = Math.floor(this.runner.elapsedS ?? 0); // the clock and the ring move each second
        if (hand !== this.lost || second !== this.shownSecond) {
          this.lost = hand;
          this.shownSecond = second;
          this.onChange();
        }
      }
      return;
    }
    if (this.phase !== "waiting" || !this.guide) return;
    const live = labelFrame(f, this.deps.inputMirrored);
    if (!live) return;
    const s = this.guide.update(live.hands, aspect, this.deps.nowS());
    this.guideState = s;
    if (s.ready) this.startCountdown();
    else this.onChange();
  }

  // ---- internals ----

  private startCountdown(): void {
    this.guide = null;
    this.phase = "countdown";
    this.lost = null;
    this.runner.start(this.durationS, this.deps.lang());
    this.onChange();
  }

  private toReady(): void {
    this.guide = null;
    this.guideState = null;
    this.lost = null;
    this.phase = "ready";
    this.onChange();
  }

  /** The first step not done yet, else the end. */
  private next(): void {
    const i = this.outcomes.findIndex((o) => !isDone(o));
    if (i === -1) {
      this.phase = "done";
      this.guide = null;
      this.onChange();
      return;
    }
    this.index = i;
    this.toReady();
  }

  private ended(session: Session | null, reason: AbortReason | "cancelled" | null): void {
    this.watches = [];
    if (!session) {
      if (this.phase !== "done") this.toReady();
      return;
    }
    const index = this.index;
    this.lastTry = index;
    const complete = reason === null || reason === "cap";
    const { pose, hand } = this.steps[index]!;
    const saving: Outcome = { kind: "saving", complete };
    this.outcomes[index] = saving;
    this.track(
      finishStep(this.deps.store, { scanId: this.scanId, about: { pose, hand, orientation: this.orientation, phoneMoved: this.phoneMoved }, session }, this.deps.analyse).then((out) => {
        // a later try of the same step replaces this one
        if (this.outcomes[index] !== saving) return;
        this.outcomes[index] = out.saved
          ? { kind: "saved", complete, step: out.step, hands: "hands" in out ? out.hands : null }
          : { kind: "not_saved", complete, session: out.session, error: out.error };
        this.onChange();
      }),
    );
    if (this.phase === "done") return; // finish() stopped it
    if (complete) this.next();
    else {
      if (reason !== "cancelled") this.interruption = reason; // also when the step ended itself ("stalled")
      this.toReady();
    }
  }

  private track(p: Promise<unknown>): void {
    const safe = p.catch(() => {}); // a failed skip mark loses nothing that was measured
    this.pending.push(safe);
  }
}
