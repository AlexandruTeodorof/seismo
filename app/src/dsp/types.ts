export const ANALYSIS_FS = 64;
export const ALGORITHM_VERSION = "1.1.0";

/** Uniformly sampled signal. valid[i] = 1 real sample, 0 inside a gap. */
export interface UniformSignal {
  fs: number;
  x: Float64Array;
  valid: Uint8Array;
}

export type Finger = "thumb" | "index" | "middle" | "ring" | "little";

export const FINGERS: readonly Finger[] = ["thumb", "index", "middle", "ring", "little"];

/** Second-order sections, each [b0, b1, b2, a0, a1, a2] with a0 = 1. */
export interface Sos {
  sections: Float64Array[];
}
