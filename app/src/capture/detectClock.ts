// Timestamps for MediaPipe's VIDEO mode, which needs strictly increasing ms across the
// landmarker's whole life, while the frame clock tS restarts at 0 on every pipeline reset.

export const NOMINAL_FRAME_MS = 33; // one frame at 30 fps

/**
 * Maps frame-clock seconds to the landmarker's monotonic ms. While tS advances the ms follow it
 * (offset by whatever earlier resets added); when tS goes back (reset) the ms advance by one
 * nominal frame and then follow the new tS, so a reset never makes later deltas creep by 1 ms.
 */
export class DetectClock {
  private lastTS = -Infinity;
  private lastMs = -1;
  private offsetMs = 0;

  ms(tS: number): number {
    const raw = Math.round(tS * 1000);
    if (tS < this.lastTS) this.offsetMs = this.lastMs + NOMINAL_FRAME_MS - raw;
    const ms = Math.max(raw + this.offsetMs, this.lastMs + 1);
    this.lastTS = tS;
    this.lastMs = ms;
    return ms;
  }
}
