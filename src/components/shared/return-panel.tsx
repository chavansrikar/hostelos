"use client";

import { useState } from "react";
import {
  CheckCircle2,
  LocateFixed,
  LogIn,
  MapPin,
  RefreshCw,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { ConfirmSheet } from "@/components/shared/confirm-sheet";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { evaluateReturnLocation, geofenceConfigOf, type GeofenceEvaluation } from "@/lib/domain/geofence";
import type { LocationEvidenceInput } from "@/lib/domain/types";
import type { RequestView } from "@/lib/data/queries";

type Outcome =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "eligible"; fix: LocationEvidenceInput; evaluation: GeofenceEvaluation }
  | { kind: "ineligible"; fix: LocationEvidenceInput; evaluation: GeofenceEvaluation }
  | { kind: "denied" }
  | { kind: "unavailable" };

function geolocationErrorMessage(code: number): "denied" | "unavailable" {
  // 1 = PERMISSION_DENIED; 2 = POSITION_UNAVAILABLE; 3 = TIMEOUT
  return code === 1 ? "denied" : "unavailable";
}

function ineligibleCopy(evaluation: GeofenceEvaluation): {
  titleKey: string;
  bodyKey: string;
  vars: Record<string, string | number>;
} {
  switch (evaluation.reason) {
    case "outside_geofence":
      return {
        titleKey: "student.return.outsideTitle",
        bodyKey: "student.return.outsideBody",
        vars: {
          distance: evaluation.distanceM ?? "—",
          radius: evaluation.radiusM ?? "—",
        },
      };
    case "low_accuracy":
      return {
        titleKey: "student.return.lowAccuracyTitle",
        bodyKey: "student.return.lowAccuracyBody",
        vars: {
          accuracy: evaluation.accuracyM !== null ? Math.round(evaluation.accuracyM) : "—",
          max: evaluation.maxAccuracyM ?? "—",
        },
      };
    case "stale_location":
      return { titleKey: "student.return.staleTitle", bodyKey: "student.return.staleBody", vars: {} };
    default:
      return { titleKey: "student.return.invalidTitle", bodyKey: "student.return.invalidBody", vars: {} };
  }
}

/**
 * Student return-confirmation workflow.
 *
 * Location is requested ONLY when the student taps the explicit check button
 * (one-shot `getCurrentPosition`, no watch, no background tracking). The fix is
 * evaluated against the hostel geofence locally for immediate feedback and is
 * then independently validated again by the backend command.
 */
export function StudentReturnPanel({
  view,
  className,
}: {
  view: RequestView;
  className?: string;
}) {
  const { db, t, perform } = useApp();
  const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!db) return null;
  const r = view.request;
  const hostel = view.hostel;
  const config = geofenceConfigOf(hostel);
  const geofenceConfigured = config !== null;

  const runCheck = () => {
    setError(null);
    if (!geofenceConfigured) {
      setOutcome({ kind: "idle" });
      setConfirmOpen(true);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setOutcome({ kind: "unavailable" });
      return;
    }
    setOutcome({ kind: "checking" });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const capturedAt = new Date(
          Number.isFinite(position.timestamp) && position.timestamp > 0 ? position.timestamp : Date.now(),
        ).toISOString();
        const fix: LocationEvidenceInput = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: position.coords.accuracy,
          capturedAt,
        };
        const evaluation = evaluateReturnLocation(hostel, fix, new Date());
        if (evaluation.eligible) {
          setOutcome({ kind: "eligible", fix, evaluation });
        } else {
          setOutcome({ kind: "ineligible", fix, evaluation });
        }
      },
      (err) => {
        setOutcome({ kind: geolocationErrorMessage(err.code) });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const submitReturn = () => {
    setError(null);
    const location =
      outcome.kind === "eligible" && geofenceConfigured ? outcome.fix : undefined;
    const result = perform(
      {
        type: "movement.confirmReturn",
        requestId: r.id,
        expectedVersion: r.version,
        ...(location ? { location } : {}),
      },
      { success: t("result.returnConfirmed"), suppressError: true },
    );
    if (result.ok) {
      setConfirmOpen(false);
    } else {
      setConfirmOpen(false);
      setError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
      if (outcome.kind === "eligible") setOutcome({ kind: "idle" });
    }
  };

  const checking = outcome.kind === "checking";

  return (
    <Card
      className={
        "border-success/40 bg-success-50/40 " + (className ?? "")
      }
      data-testid="student-return-panel"
    >
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-success-700" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{t("student.return.title")}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {geofenceConfigured
                ? t("student.return.intro", { hostel: view.hostelName })
                : t("student.return.notConfigured")}
            </p>
          </div>
        </div>

        {outcome.kind === "eligible" ? (
          <div
            className="rounded-xl border border-success/40 bg-surface p-3.5"
            data-testid="student-return-welcome"
          >
            <p className="flex items-center gap-2 text-base font-bold text-success-700">
              <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
              {t("student.return.welcome")}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {outcome.evaluation.distanceM !== null
                ? `${t("student.return.evidenceDistance")}: ${outcome.evaluation.distanceM} m · ${t("student.return.evidenceRadius")}: ${outcome.evaluation.radiusM} m · ${t("student.return.evidenceAccuracy")}: ±${Math.round(outcome.fix.accuracyM)} m`
                : t("student.return.confirmHint")}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t("student.return.confirmHint")}
            </p>
            <Button
              type="button"
              variant="success"
              size="xl"
              className="mt-3 w-full"
              data-testid="student-return-confirm"
              onClick={() => setConfirmOpen(true)}
            >
              <LogIn aria-hidden="true" /> {t("student.return.confirmCta")}
            </Button>
            <button
              type="button"
              className="focus-ring mt-2 inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              data-testid="student-return-recheck"
              onClick={runCheck}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" /> {t("common.retry")}
            </button>
          </div>
        ) : (
          <Button
            type="button"
            variant="success"
            size="xl"
            className="w-full"
            data-testid="student-detail-confirm-return"
            disabled={checking}
            onClick={runCheck}
          >
            {geofenceConfigured ? (
              <LocateFixed aria-hidden="true" />
            ) : (
              <LogIn aria-hidden="true" />
            )}
            {checking
              ? t("student.return.checking")
              : geofenceConfigured
                ? t("student.return.checkLocation")
                : t("student.return.confirmLegacy")}
          </Button>
        )}

        {outcome.kind === "ineligible" ? (
          <Alert
            tone="warning"
            icon={TriangleAlert}
            title={t(ineligibleCopy(outcome.evaluation).titleKey as Parameters<typeof t>[0], ineligibleCopy(outcome.evaluation).vars)}
            data-testid="student-return-ineligible"
          >
            <span data-testid={`student-return-${outcome.evaluation.reason}`}>
              {t(ineligibleCopy(outcome.evaluation).bodyKey as Parameters<typeof t>[0], ineligibleCopy(outcome.evaluation).vars)}
            </span>
            {config?.manualVerificationPolicy === "allow_with_reason" ? (
              <span className="mt-1 block text-xs">{t("student.return.manualHint")}</span>
            ) : null}
          </Alert>
        ) : null}

        {outcome.kind === "denied" ? (
          <Alert
            tone="danger"
            icon={ShieldAlert}
            title={t("student.return.deniedTitle")}
            data-testid="student-return-denied"
          >
            <span>{t("student.return.deniedBody")}</span>
            {config?.manualVerificationPolicy === "allow_with_reason" ? (
              <span className="mt-1 block text-xs">{t("student.return.manualHint")}</span>
            ) : null}
          </Alert>
        ) : null}

        {outcome.kind === "unavailable" ? (
          <Alert
            tone="warning"
            icon={TriangleAlert}
            title={t("student.return.unavailableTitle")}
            data-testid="student-return-unavailable"
          >
            <span>{t("student.return.unavailableBody")}</span>
            {config?.manualVerificationPolicy === "allow_with_reason" ? (
              <span className="mt-1 block text-xs">{t("student.return.manualHint")}</span>
            ) : null}
          </Alert>
        ) : null}

        {error ? (
          <Alert tone="danger" icon={TriangleAlert} data-testid="student-return-error">
            {error}
          </Alert>
        ) : null}

        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {t("student.return.gpsNotProof")}
        </p>
      </CardContent>

      <ConfirmSheet
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone="success"
        title={geofenceConfigured ? t("student.return.confirmCta") : t("student.detail.confirmReturnTitle")}
        body={
          geofenceConfigured
            ? outcome.kind === "eligible"
              ? `${t("student.return.welcome")} ${t("student.return.confirmHint")}`
              : t("student.detail.confirmReturnBody")
            : t("student.detail.confirmReturnBody")
        }
        confirmLabel={geofenceConfigured ? t("student.return.confirmCta") : t("student.detail.confirmReturn")}
        onConfirm={submitReturn}
      />
    </Card>
  );
}
