"use client";

import { useState } from "react";
import { CheckCircle2, DoorOpen, LogOut, ShieldAlert } from "lucide-react";
import { useApp } from "@/components/providers";
import { ConfirmSheet } from "@/components/shared/confirm-sheet";
import { ReturnEvidenceCard } from "@/components/shared/return-evidence";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { geofenceConfigOf } from "@/lib/domain/geofence";
import type { RequestView } from "@/lib/data/queries";
import type { Command } from "@/lib/data/commands";
import { cn } from "@/lib/utils";

type ActionKind = "approve" | "reject" | "clarify" | "exit" | "return";

/**
 * Warden decision buttons for one request, each behind an explicit ConfirmSheet.
 * Only the actions legal for the current state are rendered (server/domain
 * also enforces the transition and version).
 *
 * Return verification:
 *  - GPS geofence evidence present + eligible → method "geofence".
 *  - Hostel has no geofence configured → legacy confirm.
 *  - Geofence configured but no eligible evidence → manual override with a
 *    mandatory reason (blocked entirely when the hostel policy is gps_only).
 */
export function WardenRequestActions({
  view,
  easy = false,
  className,
}: {
  view: RequestView;
  easy?: boolean;
  className?: string;
}) {
  const { t, perform } = useApp();
  const [dialog, setDialog] = useState<ActionKind | null>(null);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const r = view.request;
  const name = view.studentName;
  const room = view.roomNumber;

  const config = geofenceConfigOf(view.hostel);
  const hasGeofenceEvidence =
    r.state === "RETURN_PENDING" &&
    r.returnEvidence?.method === "geofence" &&
    r.returnEvidence.location?.eligible === true;
  const needsManual = config !== null && !hasGeofenceEvidence;
  const manualBlocked = needsManual && config?.manualVerificationPolicy === "gps_only";

  const open = (kind: ActionKind) => {
    setNote("");
    setActionError(null);
    setDialog(kind);
  };
  const close = (next: boolean) => {
    if (!next) {
      setDialog(null);
      setActionError(null);
    }
  };

  const run = (kind: ActionKind) => {
    setActionError(null);
    let command: Command;
    let success: string;
    switch (kind) {
      case "approve":
        command = { type: "request.approve", requestId: r.id, expectedVersion: r.version, note: note.trim() || undefined };
        success = t("result.approved", { name });
        break;
      case "reject":
        command = { type: "request.reject", requestId: r.id, expectedVersion: r.version, note: note.trim() };
        success = t("result.rejected");
        break;
      case "clarify":
        command = { type: "request.clarify", requestId: r.id, expectedVersion: r.version, note: note.trim() };
        success = t("result.clarified", { name });
        break;
      case "exit":
        command = { type: "movement.verifyExit", requestId: r.id, expectedVersion: r.version };
        success = t("result.exitVerified", { name });
        break;
      case "return": {
        if (manualBlocked) return;
        if (needsManual) {
          if (note.trim().length < 5) {
            setActionError(t("warden.manual.reasonTooShort"));
            return;
          }
          command = {
            type: "movement.verifyReturn",
            requestId: r.id,
            expectedVersion: r.version,
            method: "manual_override",
            reason: note.trim(),
          };
        } else if (hasGeofenceEvidence) {
          command = {
            type: "movement.verifyReturn",
            requestId: r.id,
            expectedVersion: r.version,
            method: "geofence",
          };
        } else {
          command = {
            type: "movement.verifyReturn",
            requestId: r.id,
            expectedVersion: r.version,
            method: "legacy",
          };
        }
        success = t("result.returnVerified", { name });
        break;
      }
    }
    const isReturn = kind === "return";
    const result = perform(command, { success, suppressError: isReturn });
    if (result.ok) {
      setDialog(null);
      setActionError(null);
    } else if (isReturn) {
      setActionError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    }
  };

  const btnSize = easy ? "easy" : "sm";

  if (r.state === "PENDING") {
    return (
      <div className={cn("space-y-2", className)} data-testid={`request-actions-${r.id}`}>
        <Button
          type="button"
          variant="primary"
          size={btnSize}
          className={easy ? "w-full" : undefined}
          data-testid={`approve-${r.id}`}
          onClick={() => open("approve")}
        >
          <CheckCircle2 aria-hidden="true" /> {t("warden.goingOut.approve")}
        </Button>
        <div className={cn(easy ? "grid grid-cols-2 gap-2" : "flex flex-wrap gap-2")}>
          <Button
            type="button"
            variant="secondary"
            size={btnSize}
            data-testid={`clarify-${r.id}`}
            onClick={() => open("clarify")}
          >
            {t("warden.goingOut.clarify")}
          </Button>
          <Button
            type="button"
            variant="ghostDanger"
            size={btnSize}
            className={easy ? "border-2 border-danger/30" : undefined}
            data-testid={`reject-${r.id}`}
            onClick={() => open("reject")}
          >
            {t("warden.goingOut.reject")}
          </Button>
        </div>
        <ConfirmSheet
          open={dialog === "approve" || dialog === "reject" || dialog === "clarify"}
          onOpenChange={close}
          tone={dialog === "reject" ? "danger" : "primary"}
          title={
            dialog === "reject"
              ? t("confirm.rejectTitle", { name })
              : dialog === "clarify"
                ? t("confirm.clarifyTitle", { name })
                : t("confirm.approveTitle", { name })
          }
          body={
            dialog === "reject"
              ? t("confirm.rejectBody")
              : dialog === "clarify"
                ? t("confirm.clarifyBody")
                : t("confirm.approveBody", { name, room })
          }
          confirmLabel={
            dialog === "reject"
              ? t("confirm.rejectCta")
              : dialog === "clarify"
                ? t("confirm.clarifyCta")
                : t("confirm.approveCta")
          }
          note={
            dialog === "reject"
              ? { label: t("confirm.rejectNote"), required: true, value: note, onChange: setNote }
              : dialog === "clarify"
                ? { label: t("confirm.clarifyNote"), required: true, value: note, onChange: setNote }
                : undefined
          }
          onConfirm={() => run(dialog ?? "approve")}
        />
      </div>
    );
  }

  if (r.state === "APPROVED") {
    return (
      <div className={className} data-testid={`request-actions-${r.id}`}>
        <Button
          type="button"
          variant="success"
          size={btnSize}
          className={easy ? "w-full" : undefined}
          data-testid={`verify-exit-${r.id}`}
          onClick={() => open("exit")}
        >
          <DoorOpen aria-hidden="true" /> {t("warden.goingOut.confirmExit")}
        </Button>
        <ConfirmSheet
          open={dialog === "exit"}
          onOpenChange={close}
          tone="success"
          title={t("confirm.exitTitle", { name })}
          body={t("confirm.exitBody", { name, room })}
          confirmLabel={t("confirm.exitCta")}
          onConfirm={() => run("exit")}
        />
      </div>
    );
  }

  if (r.state === "EXIT_VERIFIED" || r.state === "OVERDUE" || r.state === "RETURN_PENDING") {
    return (
      <div className={cn("space-y-2", className)} data-testid={`request-actions-${r.id}`}>
        {r.returnEvidence ? (
          <ReturnEvidenceCard evidence={r.returnEvidence} testId={`return-evidence-${r.id}`} />
        ) : null}
        {manualBlocked ? (
          <Alert
            tone="warning"
            icon={ShieldAlert}
            className="text-xs"
            data-testid={`manual-verification-blocked-${r.id}`}
          >
            {t("warden.manual.blocked")}
          </Alert>
        ) : null}
        <Button
          type="button"
          variant="success"
          size={btnSize}
          className={easy ? "w-full" : undefined}
          data-testid={`verify-return-${r.id}`}
          disabled={manualBlocked}
          onClick={() => open("return")}
        >
          <LogOut aria-hidden="true" />
          {needsManual
            ? t("warden.manual.cta")
            : hasGeofenceEvidence
              ? t("warden.manual.geofenceCta")
              : t("warden.comingBack.confirmReturn")}
        </Button>
        <ConfirmSheet
          open={dialog === "return"}
          onOpenChange={close}
          tone={needsManual ? "primary" : "success"}
          title={needsManual ? t("warden.manual.title") : t("confirm.returnTitle", { name })}
          body={needsManual ? t("warden.manual.body") : t("confirm.returnBody", { name, room })}
          confirmLabel={needsManual ? t("warden.manual.cta") : t("confirm.returnCta")}
          note={
            needsManual
              ? {
                  label: t("warden.manual.reason"),
                  placeholder: t("warden.manual.reasonPlaceholder"),
                  required: true,
                  value: note,
                  onChange: (value) => {
                    setNote(value);
                    if (actionError) setActionError(null);
                  },
                }
              : undefined
          }
          onConfirm={() => run("return")}
        >
          {actionError ? (
            <Alert tone="danger" className="text-sm" data-testid="return-action-error">
              {actionError}
            </Alert>
          ) : null}
        </ConfirmSheet>
      </div>
    );
  }

  return null;
}
