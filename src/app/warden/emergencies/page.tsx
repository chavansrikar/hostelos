"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCheck,
  Clock,
  HeartPulse,
  PhoneCall,
  ShieldAlert,
  Siren,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { ConfirmSheet } from "@/components/shared/confirm-sheet";
import { EasyPageHeader } from "@/components/shared/shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, Avatar, EmptyState, PageHeader } from "@/components/ui/misc";
import { emergencyViewsForProfile, type EmergencyView } from "@/lib/data/queries";
import type { EmergencyType } from "@/lib/domain/types";
import { formatSmartDateTime } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Record<EmergencyType, typeof Siren> = {
  medical: HeartPulse,
  family: Users,
  safety: ShieldAlert,
  contact_warden: PhoneCall,
};

const STATUS_TONE = {
  open: "danger",
  acknowledged: "warning",
  resolved: "success",
} as const;

type Filter = "all" | "active" | "resolved";
type DialogState = { kind: "ack" | "resolve"; view: EmergencyView } | null;

export default function WardenEmergenciesPage() {
  const { db, profile, t, lang, easyMode, perform } = useApp();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>("all");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [note, setNote] = useState("");

  const views = useMemo(
    () => (db && profile ? emergencyViewsForProfile(db, profile.id) : []),
    [db, profile],
  );

  if (!db || !profile) return null;
  const tz = db.institution.timezone;

  const activeViews = views.filter((v) => v.emergency.status !== "resolved");
  const resolvedViews = views.filter((v) => v.emergency.status === "resolved");
  const shown =
    filter === "active" ? activeViews : filter === "resolved" ? resolvedViews : views;

  const openDialog = (kind: "ack" | "resolve", view: EmergencyView) => {
    setNote("");
    setDialog({ kind, view });
  };

  const run = () => {
    if (!dialog) return;
    const e = dialog.view.emergency;
    if (dialog.kind === "ack") {
      const result = perform(
        { type: "emergency.acknowledge", emergencyId: e.id, note: note.trim() || undefined },
        { success: t("warden.emergency.acknowledged") },
      );
      if (result.ok) setDialog(null);
    } else {
      const result = perform(
        { type: "emergency.resolve", emergencyId: e.id, note: note.trim() || undefined },
        { success: t("warden.emergency.resolved") },
      );
      if (result.ok) setDialog(null);
    }
  };

  const filters: { value: Filter; label: string; count: number; testId: string }[] = [
    { value: "all", label: t("common.all"), count: views.length, testId: "emergency-filter-all" },
    { value: "active", label: t("owner.emergency.filterActive"), count: activeViews.length, testId: "emergency-filter-active" },
    { value: "resolved", label: t("owner.emergency.filterResolved"), count: resolvedViews.length, testId: "emergency-filter-resolved" },
  ];

  return (
    <div data-testid="warden-emergencies-page">
      {easyMode ? (
        <EasyPageHeader
          title={t("warden.emergency.title")}
          subtitle={t("warden.emergency.subtitle")}
        />
      ) : (
        <PageHeader
          title={t("warden.emergency.title")}
          description={t("warden.emergency.subtitle")}
          className="mb-5"
        />
      )}

      {activeViews.length > 0 ? (
        <Alert
          tone="danger"
          icon={Siren}
          title={t("warden.emergency.openCount", { count: activeViews.length })}
          className="mb-4"
          data-testid="warden-emergency-banner"
        >
          {t("student.emergency.noExternal")}
        </Alert>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t("warden.emergency.title")}>
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            data-testid={f.testId}
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              "focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 px-3.5 text-sm font-semibold transition-colors",
              filter === f.value
                ? "border-brand bg-brand-50 text-brand-600"
                : "border-border bg-surface text-foreground hover:bg-surface-2",
            )}
          >
            {f.label}
            <span className="tabular rounded-full bg-surface-2 px-2 py-0.5 text-xs text-foreground">{f.count}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={ShieldAlert} title={t("warden.emergency.empty")} />
      ) : (
        <ul className="space-y-3">
          {shown.map((view) => {
            const e = view.emergency;
            const Icon = TYPE_ICONS[e.type];
            const isActive = e.status !== "resolved";
            return (
              <li key={e.id}>
                <Card
                  data-testid={`emergency-card-${e.id}`}
                  className={cn(
                    e.status === "open" && "border-danger/60 bg-danger-50/40",
                    e.status === "acknowledged" && "border-warning/50 bg-warning-50/30",
                  )}
                >
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "flex size-11 shrink-0 items-center justify-center rounded-xl text-white",
                          e.status === "open"
                            ? "bg-danger"
                            : e.status === "acknowledged"
                              ? "bg-warning"
                              : "bg-success-600",
                        )}
                      >
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold leading-tight text-foreground">
                            {t(`warden.emergency.status.${e.status}` as Parameters<typeof t>[0])}
                            {" · "}
                            {t(`student.emergency.type.${e.type}` as Parameters<typeof t>[0])}
                          </h3>
                          {e.escalatedAt ? (
                            <Badge tone="danger" data-testid={`emergency-escalated-${e.id}`}>
                              <AlertTriangle className="size-3" aria-hidden="true" />
                              {t("warden.emergency.escalated")}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                          <Avatar name={view.studentName} src={view.profile?.avatarUrl} size="xs" />
                          <span className="font-semibold text-foreground">{view.studentName}</span>
                          {view.rollNo !== "—" ? `· ${view.rollNo}` : ""} · {t("common.room")} {view.roomNumber} ·{" "}
                          {view.hostelName}
                        </p>
                      </div>
                      <Badge tone={STATUS_TONE[e.status]} size="md" data-testid={`emergency-status-${e.id}`}>
                        {t(`warden.emergency.status.${e.status}` as Parameters<typeof t>[0])}
                      </Badge>
                    </div>

                    {e.note ? (
                      <p className="rounded-xl bg-surface px-3.5 py-3 text-base leading-relaxed text-foreground">
                        {e.note}
                      </p>
                    ) : null}

                    <dl className="grid gap-2 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {t("warden.emergency.raisedAt")}
                        </dt>
                        <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                          <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                          {formatSmartDateTime(e.createdAt, now, tz, lang)}
                        </dd>
                      </div>
                      {e.acknowledgedAt ? (
                        <div>
                          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {t("warden.emergency.ackBy")}
                          </dt>
                          <dd className="mt-0.5 font-medium text-foreground">
                            {view.acknowledgedByName ?? "—"} · {formatSmartDateTime(e.acknowledgedAt, now, tz, lang)}
                          </dd>
                        </div>
                      ) : null}
                      {e.resolvedAt ? (
                        <div>
                          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {t("warden.emergency.resolvedBy")}
                          </dt>
                          <dd className="mt-0.5 font-medium text-foreground">
                            {view.resolvedByName ?? "—"} · {formatSmartDateTime(e.resolvedAt, now, tz, lang)}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                    {e.resolutionNote ? (
                      <p className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-foreground">
                        <span className="font-semibold">{t("warden.emergency.resolveNote")}: </span>
                        {e.resolutionNote}
                      </p>
                    ) : null}

                    {isActive ? (
                      <div className={cn("grid gap-2", easyMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2")}>
                        {e.status === "open" ? (
                          <Button
                            type="button"
                            variant="primary"
                            size={easyMode ? "easy" : "lg"}
                            className="w-full"
                            data-testid={`acknowledge-emergency-${e.id}`}
                            onClick={() => openDialog("ack", view)}
                          >
                            <CheckCheck aria-hidden="true" /> {t("warden.emergency.acknowledge")}
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="success"
                          size={easyMode ? "easy" : "lg"}
                          className="w-full"
                          data-testid={`resolve-emergency-${e.id}`}
                          onClick={() => openDialog("resolve", view)}
                        >
                          {t("warden.emergency.resolve")}
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmSheet
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        tone={dialog?.kind === "resolve" ? "success" : "primary"}
        title={
          dialog?.kind === "resolve"
            ? t("warden.emergency.resolve")
            : t("warden.emergency.acknowledge")
        }
        body={
          dialog
            ? `${dialog.view.studentName} · ${t(`student.emergency.type.${dialog.view.emergency.type}` as Parameters<typeof t>[0])}`
            : undefined
        }
        confirmLabel={
          dialog?.kind === "resolve"
            ? t("warden.emergency.resolve")
            : t("warden.emergency.acknowledge")
        }
        note={{
          label:
            dialog?.kind === "resolve"
              ? t("warden.emergency.resolveNote")
              : t("warden.emergency.acknowledgeNote"),
          required: false,
          value: note,
          onChange: setNote,
        }}
        onConfirm={run}
      />
    </div>
  );
}
