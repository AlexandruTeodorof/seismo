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
    const hasPresented = fin(m.presentedFrames);
    let presentedAdvanced = false;
    if (hasPresented) {
      if (this.lastPresented !== undefined && m.presentedFrames! <= this.lastPresented) return null;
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
      return this.advance(m);
    }

    return this.advance(m);
  }

  /** Advance on the current captureTime / now source; null when it does not move forward. */
  private advance(m: FrameMeta): number | null {
    let deltaS: number;
    if (this.src === "captureTime" && fin(m.captureTime) && this.lastCap !== undefined) {
      deltaS = (m.captureTime - this.lastCap) / 1000;
    } else {
      deltaS = (m.now - this.lastNow) / 1000;
    }
    if (!(deltaS > 0)) return null;
    this.lastTS += deltaS;
    this.accept(m);
    return this.lastTS;
  }
}
