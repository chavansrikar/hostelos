"use client";

import { CheckCircle2, MapPin, ShieldAlert } from "lucide-react";
import { useApp } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatTime } from "@/lib/domain/time";
import type { ReturnEvidence } from "@/lib/domain/types";

const REASON_KEY: Record<string, string> = {
  eligible: "student.return.evidenceEligible",
  not_configured: "student.return.notConfigured",
  location_missing: "student.return.invalidTitle",
  outside_geofence: "student.return.outsideTitle",
  low_accuracy: "student.return.lowAccuracyTitle",
  stale_location: "student.return.staleTitle",
  invalid_location: "student.return.invalidTitle",
};

/**
 * Read-only summary of the return location evidence attached to a request.
 * Shows distance / accuracy / radius rather than raw coordinates, and always
 * makes clear that GPS is supporting evidence, not absolute proof.
 */
export function ReturnEvidenceCard({
  evidence,
  className,
  testId,
}: {
  evidence: ReturnEvidence | null | undefined;
  className?: string;
  testId?: string;
}) {
  const { db, t, lang } = useApp();
  if (!db) return null;
  const tz = db.institution.timezone;
  const loc = evidence?.location ?? null;
  const method = evidence?.method ?? null;

  return (
    <div
      className={
        "rounded-xl border border-border bg-surface-2/50 p-3 text-sm " + (className ?? "")
      }
      data-testid={testId}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <MapPin className="size-4 text-brand" aria-hidden="true" />
          {t("student.return.evidenceTitle")}
        </p>
        {method ? (
          <Badge tone={method === "manual_override" ? "warning" : method === "geofence" ? "success" : "neutral"} data-testid={testId ? `${testId}-method` : undefined}>
            {t(`warden.return.method.${method}` as Parameters<typeof t>[0])}
          </Badge>
        ) : null}
      </div>

      {!loc && !method ? (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("warden.return.noEvidence")}</p>
      ) : null}

      {loc ? (
        <dl className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
          <div>
            <dt className="text-muted-foreground">{t("student.return.evidenceDistance")}</dt>
            <dd className="font-semibold text-foreground">
              {loc.distanceM !== null ? `${loc.distanceM} m` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("student.return.evidenceRadius")}</dt>
            <dd className="font-semibold text-foreground">
              {loc.radiusM !== null ? `${loc.radiusM} m` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("student.return.evidenceAccuracy")}</dt>
            <dd className="font-semibold text-foreground">±{Math.round(loc.accuracyM)} m</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("student.return.evidenceCaptured")}</dt>
            <dd className="font-semibold text-foreground">
              {formatTime(loc.capturedAt, tz)} · {formatDateTime(loc.capturedAt, tz, lang)}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="sr-only">{t("student.return.evidenceEligible")}</dt>
            <dd>
              {loc.eligible ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-success-700" data-testid={testId ? `${testId}-eligible` : undefined}>
                  <CheckCircle2 className="size-3.5" aria-hidden="true" /> {t("student.return.evidenceEligible")}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-danger" data-testid={testId ? `${testId}-ineligible` : undefined}>
                  <ShieldAlert className="size-3.5" aria-hidden="true" />{" "}
                  {t("student.return.evidenceNotEligible")}
                  {REASON_KEY[loc.reason] ? ` · ${t(REASON_KEY[loc.reason] as Parameters<typeof t>[0])}` : ""}
                </span>
              )}
            </dd>
          </div>
        </dl>
      ) : null}

      {evidence?.verificationNote ? (
        <p className="mt-2.5 rounded-lg bg-surface px-2.5 py-2 text-xs leading-relaxed text-foreground">
          <span className="font-semibold">{t("student.return.evidenceNote")}: </span>
          {evidence.verificationNote}
        </p>
      ) : null}
      {evidence?.verifiedAt ? (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {formatDateTime(evidence.verifiedAt, tz, lang)}
        </p>
      ) : null}
      {loc ? (
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">{t("student.return.gpsNotProof")}</p>
      ) : null}
    </div>
  );
}
