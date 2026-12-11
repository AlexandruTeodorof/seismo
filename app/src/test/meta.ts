import type { SessionMeta } from "../capture/session";

export const testMeta = (): SessionMeta => ({
  format: "seismo-landmarks", formatVersion: 2, algorithmVersion: "1.0.0", createdAt: "2026-12-06T10:00:00.000Z",
  source: "camera", facingMode: "user", imageWidth: 1280, imageHeight: 720, reportedFps: 60, measuredCameraFps: 59.8,
  inferenceFps: 30, delegate: "GPU", clock: "mediaTime", clockFellBack: false, inputMirrored: false, viewMode: "mirror", userAgent: "test", aborted: null, plannedDurationS: 20,
});
