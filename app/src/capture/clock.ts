import type { ClockSource, FrameMeta } from "./types";

const fin = (v: number | undefined): v is number => v !== undefined && Number.isFinite(v);

/** Turns video-frame metadata into seconds from the first frame (pure, no DOM). */
export class FrameClock {
  private src: ClockSource = "mediaTime";
  private fell = false;
  private started = false;
  private firstMedia = 0;
  // Last accepted value of each source (undefined: not seen / not finite on that frame).
  private lastMedia: number | undefined;
  private lastCap: number | undefined;
  private lastNow = 0;
  private lastPresented: number | undefined;
  private lastTS = 0;

  get source(): ClockSource {
    return this.src;
  }

  get fellBack(): boolean {
    return this.fell;
  }

  private accept(m: FrameMeta): void {
    this.lastMedia = fin(m.mediaTime) ? m.mediaTime : undefined;
    this.lastCap = fin(m.captureTime) ? m.captureTime : undefined;
    this.lastNow = m.now;
  }

  /** Seconds since the first frame, or null for a duplicate / non-advancing frame. */
  next(m: FrameMeta): number | null {
    if (!this.started) {
      this.started = true;
      this.src = fin(m.mediaTime) ? "mediaTime" : fin(m.captureTime) ? "captureTime" : "now";
      this.firstMedia = fin(m.mediaTime) ? m.mediaTime : 0;
      this.lastPresented = fin(m.presentedFrames) ? m.presentedFrames : undefined;
      this.accept(m);
      this.lastTS = 0;
      return 0;
    }

    // A repeated presentedFrames is a true duplicate whatever the other times say.
    // A lower one means the browser restarted its count (e.g. after an interruption): a new frame.
    const hasPresented = fin(m.presentedFrames);
    let presentedAdvanced = false;
    if (hasPresented) {
      if (m.presentedFrames === this.lastPresented) return null;
      this.lastPresented = m.presentedFrames;
      presentedAdvanced = true;
    }

    if (this.src === "mediaTime") {
      const mt = m.mediaTime;
      if (fin(mt) && this.lastMedia !== undefined) {
        if (mt > this.lastMedia) {
          this.accept(m);
          this.lastTS = mt - this.firstMedia;
          return this.lastTS;
        }
        // Without presentedFrames an equal mediaTime is a duplicate frame.
        if (!presentedAdvanced && mt === this.lastMedia) return null;
      }
      // mediaTime unusable (stuck, backwards or missing): switch for good, no time jump.
      this.src = fin(m.captureTime) ? "captureTime" : "now";
      this.fell = true;
      return this.advance(m, presentedAdvanced);
    }

    return this.advance(m, presentedAdvanced);
  }

  /** Advance on the captureTime / now source; null when time does not move forward. */
  private advance(m: FrameMeta, presentedAdvanced: boolean): number | null {
    if (this.src === "captureTime") {
      const ct = m.captureTime;
      if (fin(ct) && this.lastCap !== undefined) {
        if (ct > this.lastCap) return this.add((ct - this.lastCap) / 1000, m);
        // Without presentedFrames an equal captureTime is a duplicate frame.
        if (!presentedAdvanced && ct === this.lastCap) return null;
      }
      // captureTime unusable (stuck, backwards or missing): switch for good, no time jump.
      // With no earlier captureTime to compare (it first appeared now), bridge this frame on `now` and stay.
      if (!fin(ct) || this.lastCap !== undefined) {
        this.src = "now";
        this.fell = true;
      }
    }
    return this.add((m.now - this.lastNow) / 1000, m);
  }

  private add(deltaS: number, m: FrameMeta): number | null {
    if (!(deltaS > 0)) return null;
    this.lastTS += deltaS;
    this.accept(m);
    return this.lastTS;
  }
}
