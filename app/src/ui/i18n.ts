// Every word the app shows, in Romanian and English. The ro table must have exactly the en keys (the type checks it).
import type { Lang } from "../capture/cues";

const en = {
  appTagline: "Finger tremor, measured with your phone camera.",
  language: "Language",
  startScan: "Start scan",
  history: "History",
  scanComing: "The guided scan comes in the next build. Until then, use the capture lab.",
  openLab: "Capture lab",
  openDesignSystem: "Design system",
  notMedical: "A measurement tool, not a medical device. Your data stays on this device.",
  // design system page
  dsTitle: "Design system",
  dsIntro: "Every part of Seismo comes from here, built on the brand kit. A new part is added here first.",
  dsColour: "Colour",
  dsColourNote: "Right hand is always mint, left hand is always ice. No colour says a result is good or bad: amber only flags a problem with a recording.",
  dsType: "Type",
  dsButtons: "Buttons",
  dsBadges: "Badges",
  dsIcons: "Icons",
  dsInputs: "Inputs",
  dsStatus: "Progress and status",
  dsGhost: "Ghost hand",
  dsFromKit: "Brand kit",
  dsAdded: "Added for the app",
  rightHand: "Right hand",
  leftHand: "Left hand",
  waiting: "waiting",
  inPlace: "in place",
} as const;

export type Key = keyof typeof en;

const ro: Record<Key, string> = {
  appTagline: "Tremorul degetelor, măsurat cu camera telefonului.",
  language: "Limba",
  startScan: "Începe scanarea",
  history: "Istoric",
  scanComing: "Scanarea ghidată vine în următoarea versiune. Până atunci, folosiți laboratorul de captură.",
  openLab: "Laborator de captură",
  openDesignSystem: "Sistemul de design",
  notMedical: "Un instrument de măsurare, nu un dispozitiv medical. Datele rămân pe acest dispozitiv.",
  dsTitle: "Sistemul de design",
  dsIntro: "Fiecare parte din Seismo vine de aici, construită pe kitul de brand. O parte nouă se adaugă mai întâi aici.",
  dsColour: "Culori",
  dsColourNote: "Mâna dreaptă e mereu mentă, mâna stângă e mereu gheață. Nicio culoare nu spune că un rezultat e bun sau rău: chihlimbarul semnalează doar o problemă a înregistrării.",
  dsType: "Text",
  dsButtons: "Butoane",
  dsBadges: "Etichete",
  dsIcons: "Pictograme",
  dsInputs: "Câmpuri",
  dsStatus: "Progres și stare",
  dsGhost: "Mâna fantomă",
  dsFromKit: "Kit de brand",
  dsAdded: "Adăugat pentru aplicație",
  rightHand: "Mâna dreaptă",
  leftHand: "Mâna stângă",
  waiting: "așteaptă",
  inPlace: "în poziție",
};

export const I18N: Record<Lang, Record<Key, string>> = { en, ro };

const STORAGE_KEY = "seismo.lang";

/** The language chosen before, else the first of the browser's languages that Seismo has, else Romanian. */
export function pickLang(stored: string | null, browser: readonly string[]): Lang {
  if (stored === "ro" || stored === "en") return stored;
  for (const l of browser) {
    const base = l.toLowerCase().slice(0, 2);
    if (base === "ro" || base === "en") return base;
  }
  return "ro";
}

export class Translator {
  private listeners: (() => void)[] = [];

  constructor(public lang: Lang) {}

  t(key: Key): string {
    return I18N[this.lang][key];
  }

  set(lang: Lang): void {
    if (lang === this.lang) return;
    this.lang = lang;
    for (const f of this.listeners) f();
  }

  onChange(f: () => void): void {
    this.listeners.push(f);
  }
}

/** The page's translator: remembers the choice and keeps <html lang> in step. */
export function pageTranslator(): Translator {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    // private mode: the choice just isn't remembered
  }
  const tr = new Translator(pickLang(stored, navigator.languages ?? [navigator.language]));
  document.documentElement.lang = tr.lang;
  tr.onChange(() => {
    document.documentElement.lang = tr.lang;
    try {
      localStorage.setItem(STORAGE_KEY, tr.lang);
    } catch {
      // as above
    }
  });
  return tr;
}
