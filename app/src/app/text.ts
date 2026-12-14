// Words for what the capture and the store report, in the page's language.
import type { HandResult } from "../capture/analyzeSession";
import type { CameraError } from "../capture/cameraSession";
import type { Pose } from "../capture/poses";
import type { Key, Translator } from "../ui/i18n";

export const poseName = (tr: Translator, pose: Pose) => tr.t(`pose_${pose}` as Key);
export const poseHow = (tr: Translator, pose: Pose) => tr.t(`how_${pose}` as Key);

/** Why a hand was not measured, or null when it was. */
export function whyNotMeasured(tr: Translator, r: HandResult | undefined): string | null {
  if (r === undefined || r === null) return tr.t("why_no_hand");
  return "reason" in r ? tr.t(`why_${r.reason}` as Key) : null;
}

export function cameraErrorText(tr: Translator, { kind, error }: CameraError): string {
  if (kind === "model") return tr.t("camModel");
  switch ((error as { name?: string } | null)?.name) {
    case "NotAllowedError":
      return tr.t("camDenied");
    case "NotFoundError":
    case "OverconstrainedError":
      return tr.t("camNotFound");
    case "NotReadableError":
      return tr.t("camBusy");
    case "InsecureContextError":
      return tr.t("camHttps");
  }
  return tr.t("camOther");
}

/** 7 -> "00:07" */
export const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const locale = (tr: Translator) => (tr.lang === "ro" ? "ro-RO" : "en-GB");

/** When a scan was made, in the time zone where it was made: "Thu 24 Dec · 08:12". */
export function scanWhen(tr: Translator, iso: string, utcOffsetMin: number): string {
  const local = new Date(Date.parse(iso) + utcOffsetMin * 60_000); // read back in UTC
  const day = new Intl.DateTimeFormat(locale(tr), { weekday: "short", day: "numeric", month: "short", year: local.getUTCFullYear() === new Date().getFullYear() ? undefined : "numeric", timeZone: "UTC" }).format(local);
  const time = new Intl.DateTimeFormat(locale(tr), { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(local);
  return `${day} · ${time}`;
}

/** A calendar day ("2026-12-21"), or an instant on this device's calendar: "21 Dec 2026". */
export function dayLabel(tr: Translator, dayOrIso: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(dayOrIso) ? new Date(`${dayOrIso}T00:00:00Z`) : new Date(Date.parse(dayOrIso) - new Date(dayOrIso).getTimezoneOffset() * 60_000);
  return new Intl.DateTimeFormat(locale(tr), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/** A number with one decimal, the language's way (6.1, or 6,1 in Romanian); a dash when there is none. */
export function num1(tr: Translator, v: number | null): string {
  return v === null || !Number.isFinite(v) ? "–" : new Intl.NumberFormat(locale(tr), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
}

/** Today on this device, as a calendar day. */
export function today(now = new Date()): string {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
