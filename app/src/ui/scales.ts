// Axis steps shared by the screen charts and the PDF. Pure.

/** Log-axis steps that read well: 1, 2 and 5 of each power of ten inside [min, max] (at least the two ends' decades). */
export function logSplits(min: number, max: number): number[] {
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v >= min * 0.999 && v <= max * 1.001) out.push(Number(v.toPrecision(3)));
    }
  }
  return out;
}
