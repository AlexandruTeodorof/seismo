export type HandLabel = "left" | "right"; // the user's own hand
export type ClockSource = "mediaTime" | "captureTime" | "now";

export interface FrameMeta {
  now: number; // ms, requestVideoFrameCallback `now` or performance.now()
  mediaTime?: number; // s
  presentedFrames?: number; // rVFC running count of frames presented (absent on the rAF path)
  captureTime?: number; // ms, same origin as performance.now(); rVFC metadata.captureTime (camera frames, some browsers)
  width: number;
  height: number;
}

export interface MpHand {
  mpLabel: "Left" | "Right";
  score: number;
  xy: Float32Array; // 42 values: normalised, unmirrored
  // Depth estimates: stored for later, never used in a measurement. Absent in version 1 files.
  z?: Float32Array; // 21 values: relative to the wrist
  world?: Float32Array; // 63 values (x, y, z): metres, from the hand's centre
}

/** Every time the browser gave for a frame, as it gave it. */
export type FrameTimes = Pick<FrameMeta, "now" | "mediaTime" | "presentedFrames" | "captureTime">;

/** A video frame as it is stored: everything the tracker saw, before hands are labelled. */
export interface RecordedFrame {
  tS: number | null; // null: rejected by the clock (a repeated picture), so not searched for hands
  times: FrameTimes | null; // null: from a version 1 file
  hands: MpHand[];
}

export interface RawHand {
  label: HandLabel;
  score: number;
  xy: Float32Array;
}

/** A frame as it is measured: at most one hand per label (see labelHands). */
export interface CapturedFrame {
  tS: number;
  hands: RawHand[];
}
