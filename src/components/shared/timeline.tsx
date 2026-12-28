"use client";

import { Check, Circle, Dot } from "lucide-react";
import { useApp } from "@/components/providers";
import type { ExitRequest, MovementEvent } from "@/lib/domain/types";
import { formatDateTime } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

interface Step {
  key: string;
  label: string;
  at: string | null;
  done: boolean;
  tone?: "danger" | "warning" | "success" | "neutral";
}

function buildSteps(r: ExitRequest, t: (k: string, v?: Record<string, string | number>) => string): Step[] {
  const steps: Step[] = [{ key: "submitted", label: t("student.detail.submitted"), at: r.submittedAt, done: !!r.submittedAt }];
  if (r.state === "CANCELLED") {
    steps.push({ key: "cancelled", label: t("student.detail.cancelled"), at: r.cancelledAt, done: true, tone: "neutral" });
    return steps;
  }
  if (r.state === "REJECTED") {
    steps.push({ key: "rejected", label: t("student.detail.rejected"), at: r.decidedAt, done: true, tone: "danger" });
    return steps;
  }
  if (r.state === "NEEDS_CLARIFICATION") {
    steps.push({ key: "clarified", label: t("student.detail.clarified"), at: r.clarificationRequestedAt, done: true, tone: "warning" });
    return steps;
  }
  if (r.state === "DRAFT") return steps;

  steps.push({ key: "approved", label: t("student.detail.approved"), at: r.decidedAt, done: !!r.decidedAt, tone: "success" });
  if (["APPROVED"].includes(r.state)) return steps;
  steps.push({
    key: "exited",
    label: t("student.detail.exited"),
    at: r.exitedAt,
    done: !!r.exitedAt,
  });
  if (r.state === "OVERDUE") {
    steps.push({ key: "overdue", label: t("student.detail.overdue"), at: r.overdueFlaggedAt, done: !!r.overdueFlaggedAt, tone: "danger" });
  }
  if (r.state === "EXIT_VERIFIED") return steps;
  steps.push({
    key: "returnConfirmed",
    label: t("student.detail.returnConfirmed"),
    at: r.returnConfirmedAt,
    done: !!r.returnConfirmedAt,
  });
  if (r.state === "RETURN_PENDING") return steps;
  steps.push({
    key: "returned",
    label: t("student.detail.returned"),
    at: r.returnedAt,
    done: !!r.returnedAt,
    tone: "success",
  });
  return steps;
}

export function StatusTimeline({ request }: { request: ExitRequest }) {
  const { t, lang, db } = useApp();
  const tz = db?.institution.timezone ?? "Asia/Kolkata";
  const steps = buildSteps(request, (k, v) => t(k as Parameters<typeof t>[0], v));
  return (
    <ol className="space-y-0" data-testid="status-timeline">
      {steps.map((step, i) => {
        const toneCls =
          step.tone === "danger"
            ? "border-danger bg-danger text-white"
            : step.tone === "warning"
              ? "border-warning bg-warning text-white"
              : step.tone === "success"
                ? "border-success-600 bg-success-600 text-white"
                : step.done
                  ? "border-brand bg-brand text-white"
                  : "border-border-strong bg-surface text-muted-foreground";
        return (
          <li key={step.key} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2", toneCls)}>
                {step.done ? <Check className="size-3.5" aria-hidden="true" /> : <Circle className="size-2.5" aria-hidden="true" />}
              </span>
              {i < steps.length - 1 ? <span className={cn("my-0.5 w-0.5 flex-1", step.done ? "bg-brand/30" : "bg-border")} aria-hidden="true" /> : null}
            </div>
            <div className="min-w-0 flex-1 pb-4">
              <p className={cn("text-sm font-semibold leading-snug", step.done ? "text-foreground" : "text-muted-foreground")}>{step.label}</p>
              {step.at ? (
                <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(step.at, tz, lang)}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function MovementEventList({ events }: { events: MovementEvent[] }) {
  const { t, lang, db } = useApp();
  const tz = db?.institution.timezone ?? "Asia/Kolkata";
  if (events.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="no-events">
        {t("student.detail.noEvents")}
      </p>
    );
  }
  const labelKey: Record<MovementEvent["type"], Parameters<typeof t>[0]> = {
    EXIT_VERIFIED: "student.detail.exited",
    RETURN_VERIFIED: "student.detail.returned",
    RETURN_CONFIRMED: "student.detail.returnConfirmed",
    OVERDUE_FLAGGED: "student.detail.overdue",
    EMERGENCY_REPORTED: "student.detail.emergency",
  };
  return (
    <ul className="space-y-2" data-testid="movement-events">
      {events.map((e) => (
        <li key={e.id} className="flex items-start gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm">
          <Dot className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-snug text-foreground">{t(labelKey[e.type])}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatDateTime(e.occurredAt, tz, lang)} · {e.actorName}
            </p>
            {e.note ? <p className="mt-1 text-xs leading-relaxed text-foreground/80">{e.note}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
