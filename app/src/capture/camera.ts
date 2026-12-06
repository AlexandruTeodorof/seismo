export class InsecureContextError extends Error {
  constructor() {
    super("navigator.mediaDevices is unavailable (insecure context)");
    this.name = "InsecureContextError";
  }
}

export async function openCamera(
  video: HTMLVideoElement,
): Promise<{ stream: MediaStream; settings: MediaTrackSettings }> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new InsecureContextError();
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: "user",
      frameRate: { ideal: 60 },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  });
  video.playsInline = true;
  video.muted = true;
  video.srcObject = stream;
  try {
    await video.play();
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    throw e;
  }
  const track = stream.getVideoTracks()[0];
  return { stream, settings: track ? track.getSettings() : {} };
}

export function cameraErrorMessage(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  switch (name) {
    case "NotAllowedError":
      return "Camera permission was denied. Allow camera access in the browser settings and reload.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No usable front camera was found.";
    case "NotReadableError":
      return "The camera is in use by another app.";
    case "InsecureContextError":
      return "The camera needs HTTPS. Open the app over https://.";
  }
  const msg = err instanceof Error ? err.message : String(err);
  return `Could not open the camera: ${msg}`;
}
