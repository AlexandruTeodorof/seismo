export interface Sig {
  t: Float64Array;
  x: Float64Array;
}

/** mulberry32 seeded PRNG returning uniform values in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(r: () => number): number {
  const u = 1 - r();
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function sine(opts: {
  hz: number;
  amp: number;
  durationS: number;
  fps: number;
  phase?: number;
  jitterS?: number;
  seed?: number;
}): Sig {
  const { hz, amp, durationS, fps, phase = 0, jitterS = 0, seed = 1 } = opts;
  const n = Math.floor(durationS * fps);
  const r = rng(seed);
  const t = new Float64Array(n);
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const jitter = jitterS > 0 ? (r() * 2 - 1) * jitterS : 0;
    t[i] = Math.max(0, i / fps + jitter);
    x[i] = amp * Math.sin(2 * Math.PI * hz * t[i]! + phase);
  }
  return { t, x };
}

/** Sine whose instantaneous frequency (Hz) at time t is hzPerSecond(t); phase = 2π∫f. */
export function chirpByWindow(opts: {
  hzPerSecond: (tS: number) => number;
  amp: number;
  durationS: number;
  fps: number;
}): Sig {
  const { hzPerSecond, amp, durationS, fps } = opts;
  const n = Math.floor(durationS * fps);
  const sub = 20;
  const dt = 1 / fps / sub;
  const t = new Float64Array(n);
  const x = new Float64Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    t[i] = i / fps;
    x[i] = amp * Math.sin(phase);
    for (let k = 0; k < sub; k++) {
      const ta = t[i]! + k * dt;
      phase += 2 * Math.PI * 0.5 * (hzPerSecond(ta) + hzPerSecond(ta + dt)) * dt;
    }
  }
  return { t, x };
}

export function addNoise(sig: Sig, sd: number, seed: number): Sig {
  const r = rng(seed);
  const x = new Float64Array(sig.x.length);
  for (let i = 0; i < x.length; i++) x[i] = sig.x[i]! + sd * gaussian(r);
  return { t: sig.t.slice(), x };
}

/** Adds a permanent raised-cosine step of height amp over durationMs at each time. */
export function injectJerks(
  sig: Sig,
  opts: { timesS: number[]; amp: number; durationMs: number },
): Sig {
  const d = opts.durationMs / 1000;
  const x = sig.x.slice();
  for (const ts of opts.timesS) {
    for (let i = 0; i < x.length; i++) {
      const u = sig.t[i]! - ts;
      if (u <= 0) continue;
      const step = u >= d ? opts.amp : opts.amp * 0.5 * (1 - Math.cos((Math.PI * u) / d));
      x[i] = x[i]! + step;
    }
  }
  return { t: sig.t.slice(), x };
}

/** Removes samples with fromS <= t < toS. */
export function dropFrames(sig: Sig, opts: { fromS: number; toS: number }): Sig {
  const keep: number[] = [];
  for (let i = 0; i < sig.t.length; i++) {
    if (sig.t[i]! < opts.fromS || sig.t[i]! >= opts.toS) keep.push(i);
  }
  return {
    t: Float64Array.from(keep, (i) => sig.t[i]!),
    x: Float64Array.from(keep, (i) => sig.x[i]!),
  };
}
