import type { ClockSource, FrameMeta } from "./types";

/** Turns video-frame metadata into seconds from the first frame (pure, no DOM). */
export class FrameClock {
  private src: ClockSource = "mediaTime";
  private fell = false;
  private started = false;
  private firstMedia = 0;
  private lastMedia = 0;
  private firstNow = 0;
  private lastNow = 0;
  private lastTS = 0;

  get source(): ClockSource {
    return this.src;
  }

  get fellBack(): boolean {
    return this.fell;
  }

  /** Seconds since the first frame, or null for a duplicate / non-advancing frame. */
  next(m: FrameMeta): number | null {
    if (!this.started) {
      this.started = true;
      this.src = Number.isFinite(m.mediaTime) ? "mediaTime" : "now";
      this.firstMedia = m.mediaTime ?? 0;
      this.lastMedia = this.firstMedia;
      this.firstNow = m.now;
      this.lastNow = m.now;
      this.lastTS = 0;
      return 0;
    }

    if (this.src === "mediaTime") {
      const mt = m.mediaTime;
      if (mt !== undefined && Number.isFinite(mt)) {
        if (mt === this.lastMedia) return null;
        if (mt > this.lastMedia) {
          this.lastMedia = mt;
          this.lastNow = m.now;
          this.lastTS = mt - this.firstMedia;
          return this.lastTS;
        }
      }
      this.src = "now";
      this.fell = true;
    }

    if (!(m.now > this.lastNow)) return null;
    this.lastTS += (m.now - this.lastNow) / 1000;
    this.lastNow = m.now;
    return this.lastTS;
  }
}
