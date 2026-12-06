import type { FrameMeta } from "./types";

/**
 * Calls onFrame once per new video frame until the returned stop function is called.
 * The next callback is registered before onFrame runs, so an exception in onFrame
 * never kills the loop; each distinct error message is logged once and passed to onError
 * (so the page can show it where there is no console, e.g. on an iPhone).
 */
export function startFrameLoop(
  video: HTMLVideoElement,
  onFrame: (m: FrameMeta) => void,
  onError?: (e: unknown) => void,
): () => void {
  let stopped = false;
  let handle = 0;
  const logged = new Set<string>();
  const safe = (m: FrameMeta) => {
    try {
      onFrame(m);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!logged.has(msg)) {
        logged.add(msg);
        console.error("frame loop: onFrame threw", e);
        onError?.(e);
      }
    }
  };

  if (typeof video.requestVideoFrameCallback === "function") {
    const cb: VideoFrameRequestCallback = (now, meta) => {
      if (stopped) return;
      handle = video.requestVideoFrameCallback(cb);
      safe({ now, mediaTime: meta.mediaTime, presentedFrames: meta.presentedFrames, captureTime: meta.captureTime, width: meta.width, height: meta.height });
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
    handle = requestAnimationFrame(tick);
    if (video.currentTime !== lastTime && video.videoWidth > 0) {
      lastTime = video.currentTime;
      safe({
        now: performance.now(),
        mediaTime: video.currentTime,
        width: video.videoWidth,
        height: video.videoHeight,
      });
    }
  };
  handle = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(handle);
  };
}
