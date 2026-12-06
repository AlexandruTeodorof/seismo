import type { FrameMeta } from "./types";

export function startFrameLoop(video: HTMLVideoElement, onFrame: (m: FrameMeta) => void): () => void {
  let stopped = false;
  let handle = 0;

  if (typeof video.requestVideoFrameCallback === "function") {
    const cb: VideoFrameRequestCallback = (now, meta) => {
      if (stopped) return;
      onFrame({ now, mediaTime: meta.mediaTime, width: meta.width, height: meta.height });
      handle = video.requestVideoFrameCallback(cb);
    };
    handle = video.requestVideoFrameCallback(cb);
    return () => {
      stopped = true;
      video.cancelVideoFrameCallback(handle);
    };
  }

  let lastTime = -1;
  const tick = () => {
    if (stopped) return;
    if (video.currentTime !== lastTime && video.videoWidth > 0) {
      lastTime = video.currentTime;
      onFrame({
        now: performance.now(),
        mediaTime: video.currentTime,
        width: video.videoWidth,
        height: video.videoHeight,
      });
    }
    handle = requestAnimationFrame(tick);
  };
  handle = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(handle);
  };
}
