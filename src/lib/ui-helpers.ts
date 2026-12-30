import type { TFunction } from "@/i18n";
import type { RequestView } from "@/lib/data/queries";
import { formatDuration, formatSmartDateTime } from "@/lib/domain/time";
import type { Language, Role } from "@/lib/domain/types";

export function homeForRole(role: Role | null | undefined): string {
  if (role === "super_admin") return "/owner";
  if (role === "monitor") return "/monitor";
  if (role === "warden") return "/warden";
  if (role === "student") return "/student";
  return "/login";
}

/** UI visibility helper mirroring `policies.isManager`; the domain layer remains the authority. */
export function isManagerRole(role: Role | null | undefined): boolean {
  return role === "super_admin" || role === "monitor";
}

/** Text read aloud for a warden request card (uses translated labels). */
export function requestSpeech(
  view: RequestView,
  now: Date,
  tz: string,
  lang: Language,
  t: TFunction,
): string {
  const r = view.request;
  const parts = [
    view.studentName,
    `${t("common.room")} ${view.roomNumber}`,
    `${t("common.destination")}: ${r.destination}`,
    `${t("common.reason")}: ${t(`reason.${r.reasonCategory}`)} — ${r.reasonText}`,
    `${t("common.expectedReturn")}: ${formatSmartDateTime(r.expectedReturnAt, now, tz, lang)}`,
  ];
  if (view.participants.length > 1) {
    const names = view.participants
      .filter((p) => !p.isLead)
      .map((p) => p.fullName)
      .join(", ");
    parts.push(t("group.speech", { count: view.participants.length, names }));
  }
  return parts.join(". ");
}

export function minutesLateLabel(expectedIso: string, now: Date, lang: Language): string {
  const mins = Math.max(0, Math.floor((now.getTime() - new Date(expectedIso).getTime()) / 60000));
  return formatDuration(mins, lang);
}
