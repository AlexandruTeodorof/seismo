export type Lang = "ro" | "en";

export interface CueSet {
  hold: string;
  three: string;
  two: string;
  one: string;
  relax: string;
}

/** Spoken step cues. Romanian uses comma-below diacritics (U+0219, U+021B). */
export const CUE_TEXT: Record<Lang, CueSet> = {
  en: { hold: "Hold", three: "three", two: "two", one: "one", relax: "Relax" },
  ro: { hold: "Nemișcat", three: "trei", two: "doi", one: "unu", relax: "Relaxați" },
};

/**
 * Cue timeline for one step. Recording starts at t = 0; the countdown runs
 * from -4 s to -1 s, and the relax cue fires at the end of the step.
 */
export function cueSchedule(durationS: number, lang: Lang): { atS: number; text: string }[] {
  const t = CUE_TEXT[lang];
  return [
    { atS: -4, text: t.hold },
    { atS: -3, text: t.three },
    { atS: -2, text: t.two },
    { atS: -1, text: t.one },
    { atS: durationS, text: t.relax },
  ];
}
