import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import type { MpHand } from "./types";

export interface Landmarker {
  delegate: "GPU" | "CPU";
  detect(source: HTMLVideoElement, tS: number): MpHand[];
  close(): void;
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
  let hl: HandLandmarker;
  try {
    hl = await make("GPU");
  } catch {
    delegate = "CPU";
    hl = await make("CPU");
  }
  let lastMs = -1;
  return {
    delegate,
    detect(source, tS) {
      if (!source.videoWidth) return [];
      const ms = Math.max(Math.round(tS * 1000), lastMs + 1);
      lastMs = ms;
      const result = hl.detectForVideo(source, ms);
      const sides = result.handedness ?? result.handednesses ?? [];
      const hands: MpHand[] = [];
      result.landmarks.forEach((lm, i) => {
        const cat = sides[i]?.[0];
        if (!cat) return;
        const xy = new Float32Array(lm.length * 2);
        lm.forEach((p, k) => {
          xy[2 * k] = p.x;
          xy[2 * k + 1] = p.y;
        });
        hands.push({ mpLabel: cat.categoryName === "Left" ? "Left" : "Right", score: cat.score, xy });
      });
      return hands;
    },
    close() {
      hl.close();
    },
  };
}
