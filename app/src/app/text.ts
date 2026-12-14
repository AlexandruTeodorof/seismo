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
