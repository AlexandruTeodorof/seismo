import { FilesetResolver, HandLandmarker, type HandLandmarkerResult } from "@mediapipe/tasks-vision";
import { DetectClock } from "./detectClock";
import type { MpHand } from "./types";

export interface Landmarker {
  delegate: "GPU" | "CPU";
  /** Why the GPU delegate could not be created (then delegate is "CPU"), else null. */
  gpuError: string | null;
  detect(source: HTMLVideoElement, tS: number): MpHand[];
  close(): void;
}

/** Every hand MediaPipe found, with its own label. */
export function toMpHands(result: HandLandmarkerResult): MpHand[] {
  const sides = result.handedness ?? result.handednesses ?? [];
  const hands: MpHand[] = [];
  result.landmarks.forEach((lm, i) => {
    const cat = sides[i]?.[0];
    if (!cat) return;
    const world = result.worldLandmarks?.[i];
    hands.push({
      mpLabel: cat.categoryName === "Left" ? "Left" : "Right",
      score: cat.score,
      xy: Float32Array.from(lm.flatMap((p) => [p.x, p.y])),
      z: Float32Array.from(lm, (p) => p.z),
      ...(world && { world: Float32Array.from(world.flatMap((p) => [p.x, p.y, p.z])) }),
    });
  });
  return hands;
}

export async function createLandmarker(): Promise<Landmarker> {
  const base = import.meta.env.BASE_URL;
  const fileset = await FilesetResolver.forVisionTasks(base + "mediapipe/wasm");
  const make = (delegate: "GPU" | "CPU") =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: base + "mediapipe/hand_landmarker.task", delegate },
      runningMode: "VIDEO",
      numHands: 2,
    });
  let delegate: "GPU" | "CPU" = "GPU";
  let gpuError: string | null = null;
  let hl: HandLandmarker;
  try {
    hl = await make("GPU");
  } catch (e) {
    gpuError = e instanceof Error ? e.message : String(e);
    console.warn("hand landmarker: GPU delegate failed, using CPU", e);
    delegate = "CPU";
    hl = await make("CPU");
  }
  const clock = new DetectClock();
  return {
    delegate,
    gpuError,
    detect(source, tS) {
      if (!source.videoWidth) return [];
      return toMpHands(hl.detectForVideo(source, clock.ms(tS)));
    },
    close() {
      hl.close();
    },
  };
}
