import type { Lang } from "./cues";

/** Thin DOM wrapper over window.speechSynthesis. Every call is a silent no-op when speech is unavailable. */

const LANG_TAG: Record<Lang, string> = { ro: "ro-RO", en: "en-US" };

function synth(): SpeechSynthesis | null {
  return typeof speechSynthesis === "undefined" ? null : speechSynthesis;
}

/** Call inside a tap handler (iOS requires a user gesture before speech works). */
export function unlockSpeech(): void {
  const s = synth();
  if (!s || typeof SpeechSynthesisUtterance === "undefined") return;
  try {
    s.speak(new SpeechSynthesisUtterance(""));
  } catch {
    // Speech is a progressive enhancement; ignore failures.
  }
}

/** Speaks text in the given language. Returns false (and says nothing) when no voice matches. */
export function speak(text: string, lang: Lang): boolean {
  const s = synth();
  if (!s || typeof SpeechSynthesisUtterance === "undefined") return false;
  const prefix = lang;
  const voice = s.getVoices().find((v) => v.lang.toLowerCase().startsWith(prefix));
  if (!voice) return false;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG_TAG[lang];
    u.voice = voice;
    s.speak(u);
    return true;
  } catch {
    return false;
  }
}
