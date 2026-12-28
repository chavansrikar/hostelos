"use client";

import { useState } from "react";
import { CheckCircle2, DoorOpen, LogOut } from "lucide-react";
import { useApp } from "@/components/providers";
import { ConfirmSheet } from "@/components/shared/confirm-sheet";
import { Button } from "@/components/ui/button";
import type { RequestView } from "@/lib/data/queries";
import type { Command } from "@/lib/data/commands";
import { cn } from "@/lib/utils";

type ActionKind = "approve" | "reject" | "clarify" | "exit" | "return";

/**
 * Warden decision buttons for one request, each behind an explicit ConfirmSheet.
 * Only the actions legal for the current state are rendered (server/domain
 * also enforces the transition and version).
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
  const r = view.request;
  const name = view.studentName;
  const room = view.roomNumber;

  const open = (kind: ActionKind) => {
    setNote("");
    setDialog(kind);
  };
  const close = (next: boolean) => {
    if (!next) setDialog(null);
  };

  const run = (kind: ActionKind) => {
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
      case "return":
        command = { type: "movement.verifyReturn", requestId: r.id, expectedVersion: r.version };
        success = t("result.returnVerified", { name });
        break;
    }
    const result = perform(command, { success });
    if (result.ok) setDialog(null);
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
      <div className={className} data-testid={`request-actions-${r.id}`}>
        <Button
          type="button"
          variant="success"
          size={btnSize}
          className={easy ? "w-full" : undefined}
          data-testid={`verify-return-${r.id}`}
          onClick={() => open("return")}
        >
          <LogOut aria-hidden="true" /> {t("warden.comingBack.confirmReturn")}
        </Button>
        <ConfirmSheet
          open={dialog === "return"}
          onOpenChange={close}
          tone="success"
          title={t("confirm.returnTitle", { name })}
          body={t("confirm.returnBody", { name, room })}
          confirmLabel={t("confirm.returnCta")}
          onConfirm={() => run("return")}
        />
      </div>
    );
  }

  return null;
}
