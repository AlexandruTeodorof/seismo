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
}

export interface RawHand {
  label: HandLabel;
  score: number;
  xy: Float32Array;
}

export interface CapturedFrame {
  tS: number;
  hands: RawHand[];
}
