// Every word the app shows, in Romanian and English. The ro table must have exactly the en keys (the type checks it).
import type { Lang } from "../capture/cues";

const en = {
  appTagline: "Finger tremor, measured with your phone camera.",
  language: "Language",
  startScan: "Start scan",
  history: "History",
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
  dsScan: "Scan",
  dsFromKit: "Brand kit",
  dsAdded: "Added for the app",
  rightHand: "Right hand",
  leftHand: "Left hand",
  waiting: "waiting",
  inPlace: "in place",
  // scan: before
  back: "Back",
  ratingTitle: "How is your tremor today?",
  ratingScaleNote: "0 = none, 10 = the worst it gets.",
  ratingAria: "Tremor today, 0 to 10",
  noteLabel: "Anything different today? · optional",
  notePlaceholder: "Sleep, coffee, stress, medicine…",
  eachRecording: "Each recording",
  pointingLabel: "Fingers pointing",
  pointingTogether: "Both hands together",
  pointingEach: "One hand at a time",
  scanLength: "{n} recordings · about {m} min",
  propPhone: "Prop the phone upright or on its side, and leave it there.",
  ratingFirst: "Choose a number first.",
  // poses
  pose_fingers_up: "Fingers up",
  pose_arm_out: "Arm out, palm down",
  pose_rest: "Rest",
  pose_pointing: "Fingers pointing",
  how_fingers_up: "Elbow bent, fingers up and apart, back of the hand to the phone.",
  how_arm_out: "Arm stretched toward the phone, palm down, fingers apart.",
  how_rest: "Forearm and hand lying loose on the table, palm down.",
  how_pointing: "Elbows out, fingertips pointing at each other at chest height, not touching.",
  poseOf: "Pose {n} of 4 · {name}",
  bothHands: "Both hands",
  // scan: camera
  camStarting: "Starting the camera…",
  camOn: "Turn the camera on",
  camDenied: "Seismo may not use the camera. Allow it in the browser settings, then turn the camera on.",
  camNotFound: "No front camera was found.",
  camBusy: "Another app is using the camera.",
  camHttps: "The camera needs a secure page (https).",
  camOther: "The camera could not start.",
  camModel: "The hand tracker could not load. Check the connection and try again.",
  camInterrupted: "The camera was interrupted.",
  camStopped: "The camera stopped.",
  readyTitle: "Tap record, then put your hand in the ghost",
  readyTitleBoth: "Tap record, then put your hands in the ghosts",
  readySub: "Recording starts by itself when your hand fits.",
  waitingSub: "Waiting for your hand. Recording starts by itself.",
  countdownSub: "Recording starts at zero. Keep your hand where it is.",
  measuringTitle: "Keep your hand where it is.",
  measuringTitleBoth: "Keep your hands where they are.",
  measuringSub: "Don't hold the tremor back. Recording {n} of {total}.",
  recStart: "Start",
  recStartAria: "Start recording",
  recWaiting: "Waiting",
  recCancelAria: "Cancel, recording has not started",
  recStop: "Stop · redo",
  recStopAria: "Stop and redo this recording",
  rec: "REC {t}",
  movedPhone: "I moved the phone",
  skip: "Skip",
  startAnyway: "Start anyway",
  closeScan: "End the scan",
  endTitle: "End the scan?",
  endBody: "The recordings already made are kept.",
  endConfirm: "End scan",
  keepGoing: "Keep going",
  int_stopped_early: "Stopped. Record this one again when you are ready.",
  int_hidden: "Stopped: Seismo went to the background. Record this one again.",
  int_resized: "Stopped: the picture changed (did the phone turn?). Record this one again.",
  int_stalled: "Stopped: the camera stopped sending pictures. Record this one again.",
  prevNotMeasured: "The last recording was not measured: {why}.",
  redoIt: "Do it again",
  // scan: after
  doneTitle: "Scan saved",
  doneSub: "Everything stays on this device.",
  st_measured: "Measured",
  st_not_measured: "Not measured",
  st_skipped: "Skipped",
  st_not_recorded: "Not recorded",
  st_saving: "Analysing…",
  st_later: "Saved · analysed later",
  st_not_saved: "Not saved",
  st_stopped: "Stopped early",
  differentFraming: "Different framing",
  downloadRecording: "Download the recording",
  redo: "Redo",
  done: "Done",
  why_too_short: "too short",
  why_invalid_missing: "too many pictures without the hand",
  why_no_hand: "the hand was not seen",
  why_bad_timestamps: "the camera's timing was wrong",
  why_low_fps: "the camera was too slow",
  why_incomplete: "the recording stopped too soon",
  why_wrong_hand: "check which hand you used",
} as const;

export type Key = keyof typeof en;

const ro: Record<Key, string> = {
  appTagline: "Tremorul degetelor, măsurat cu camera telefonului.",
  language: "Limba",
  startScan: "Începe scanarea",
  history: "Istoric",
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
  dsScan: "Scanare",
  dsFromKit: "Kit de brand",
  dsAdded: "Adăugat pentru aplicație",
  rightHand: "Mâna dreaptă",
  leftHand: "Mâna stângă",
  waiting: "așteaptă",
  inPlace: "în poziție",
  back: "Înapoi",
  ratingTitle: "Cum este tremorul azi?",
  ratingScaleNote: "0 = deloc, 10 = cel mai puternic.",
  ratingAria: "Tremorul de azi, de la 0 la 10",
  noteLabel: "Ceva diferit azi? · opțional",
  notePlaceholder: "Somn, cafea, stres, medicamente…",
  eachRecording: "Fiecare înregistrare",
  pointingLabel: "Degete îndreptate",
  pointingTogether: "Ambele mâini deodată",
  pointingEach: "Câte o mână",
  scanLength: "{n} înregistrări · cam {m} min",
  propPhone: "Sprijiniți telefonul în picioare sau culcat și lăsați-l acolo.",
  ratingFirst: "Alegeți mai întâi un număr.",
  pose_fingers_up: "Degete în sus",
  pose_arm_out: "Braț întins, palma în jos",
  pose_rest: "Repaus",
  pose_pointing: "Degete îndreptate",
  how_fingers_up: "Cotul îndoit, degetele în sus și depărtate, dosul mâinii spre telefon.",
  how_arm_out: "Brațul întins spre telefon, palma în jos, degetele depărtate.",
  how_rest: "Antebrațul și mâna sprijinite relaxat pe masă, palma în jos.",
  how_pointing: "Coatele în lateral, vârfurile degetelor îndreptate unele spre altele la nivelul pieptului, fără să se atingă.",
  poseOf: "Poziția {n} din 4 · {name}",
  bothHands: "Ambele mâini",
  camStarting: "Se pornește camera…",
  camOn: "Porniți camera",
  camDenied: "Seismo nu are voie să folosească camera. Permiteți-o în setările browserului, apoi porniți camera.",
  camNotFound: "Nu s-a găsit o cameră frontală.",
  camBusy: "Altă aplicație folosește camera.",
  camHttps: "Camera are nevoie de o pagină securizată (https).",
  camOther: "Camera nu a putut porni.",
  camModel: "Urmărirea mâinii nu s-a putut încărca. Verificați conexiunea și încercați din nou.",
  camInterrupted: "Camera a fost întreruptă.",
  camStopped: "Camera s-a oprit.",
  readyTitle: "Apăsați înregistrare, apoi puneți mâna pe mâna desenată",
  readyTitleBoth: "Apăsați înregistrare, apoi puneți mâinile pe mâinile desenate",
  readySub: "Înregistrarea pornește singură când mâna se potrivește.",
  waitingSub: "Se așteaptă mâna. Înregistrarea pornește singură.",
  countdownSub: "Înregistrarea pornește la zero. Țineți mâna unde este.",
  measuringTitle: "Țineți mâna unde este.",
  measuringTitleBoth: "Țineți mâinile unde sunt.",
  measuringSub: "Nu rețineți tremorul. Înregistrarea {n} din {total}.",
  recStart: "Start",
  recStartAria: "Începeți înregistrarea",
  recWaiting: "Așteaptă",
  recCancelAria: "Anulați, înregistrarea nu a început",
  recStop: "Stop · reluați",
  recStopAria: "Opriți și reluați această înregistrare",
  rec: "REC {t}",
  movedPhone: "Am mutat telefonul",
  skip: "Săriți",
  startAnyway: "Porniți oricum",
  closeScan: "Încheiați scanarea",
  endTitle: "Încheiați scanarea?",
  endBody: "Înregistrările făcute rămân salvate.",
  endConfirm: "Încheiați",
  keepGoing: "Continuați",
  int_stopped_early: "Oprit. Înregistrați din nou când sunteți gata.",
  int_hidden: "Oprit: Seismo a trecut în fundal. Înregistrați din nou.",
  int_resized: "Oprit: imaginea s-a schimbat (s-a rotit telefonul?). Înregistrați din nou.",
  int_stalled: "Oprit: camera nu mai trimite imagini. Înregistrați din nou.",
  prevNotMeasured: "Ultima înregistrare nu a fost măsurată: {why}.",
  redoIt: "Refaceți",
  doneTitle: "Scanare salvată",
  doneSub: "Totul rămâne pe acest dispozitiv.",
  st_measured: "Măsurat",
  st_not_measured: "Nemăsurat",
  st_skipped: "Sărit",
  st_not_recorded: "Neînregistrat",
  st_saving: "Se analizează…",
  st_later: "Salvat · analizat mai târziu",
  st_not_saved: "Nesalvat",
  st_stopped: "Oprit devreme",
  differentFraming: "Încadrare diferită",
  downloadRecording: "Descărcați înregistrarea",
  redo: "Refaceți",
  done: "Gata",
  why_too_short: "prea scurtă",
  why_invalid_missing: "prea multe imagini fără mână",
  why_no_hand: "mâna nu s-a văzut",
  why_bad_timestamps: "timpii camerei au fost greșiți",
  why_low_fps: "camera a fost prea lentă",
  why_incomplete: "înregistrarea s-a oprit prea devreme",
  why_wrong_hand: "verificați ce mână ați folosit",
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

  /** The text, with {name} filled in from vars. */
  t(key: Key, vars?: Record<string, string | number>): string {
    const text = I18N[this.lang][key];
    return vars ? text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all)) : text;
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
