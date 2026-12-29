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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { TextAreaField } from "@/components/ui/form";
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

export default function OwnerEmergenciesPage() {
  const { db, profile, t, lang, perform } = useApp();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>("all");
  const [target, setTarget] = useState<EmergencyView | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const views = useMemo(
    () => (db && profile ? emergencyViewsForProfile(db, profile.id) : []),
    [db, profile],
  );

  if (!db || !profile) return null;
  const tz = db.institution.timezone;

  const activeViews = views.filter((v) => v.emergency.status !== "resolved");
  const resolvedViews = views.filter((v) => v.emergency.status === "resolved");
  const shown = filter === "active" ? activeViews : filter === "resolved" ? resolvedViews : views;

  const openResolve = (view: EmergencyView) => {
    setTarget(view);
    setNote("");
    setError(null);
  };

  const submitResolve = () => {
    if (!target) return;
    if (note.trim().length < 2) {
      setError(t("owner.emergency.resolutionRequired"));
      return;
    }
    const result = perform(
      { type: "emergency.resolve", emergencyId: target.emergency.id, note: note.trim() },
      { success: t("owner.emergency.resolvedToast"), suppressError: true },
    );
    if (result.ok) {
      setTarget(null);
    } else {
      setError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    }
  };

  const filters: { value: Filter; label: string; count: number; testId: string }[] = [
    { value: "all", label: t("owner.emergency.filterAll"), count: views.length, testId: "owner-emergency-filter-all" },
    { value: "active", label: t("owner.emergency.filterActive"), count: activeViews.length, testId: "owner-emergency-filter-active" },
    { value: "resolved", label: t("owner.emergency.filterResolved"), count: resolvedViews.length, testId: "owner-emergency-filter-resolved" },
  ];

  return (
    <div className="space-y-5" data-testid="owner-emergencies-page">
      <PageHeader
        title={t("owner.emergency.title")}
        description={t("owner.emergency.subtitle")}
      />

      {activeViews.length > 0 ? (
        <Alert
          tone="danger"
          icon={Siren}
          title={`${activeViews.length} · ${t("owner.emergency.filterActive")}`}
          data-testid="owner-emergency-banner"
        >
          {t("owner.emergency.subtitle")}
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-2" role="group" aria-label={t("owner.emergency.title")}>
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
        <EmptyState icon={ShieldAlert} title={t("owner.emergency.empty")} />
      ) : (
        <div className="space-y-3">
          {shown.map((view) => {
            const e = view.emergency;
            const Icon = TYPE_ICONS[e.type];
            const isActive = e.status !== "resolved";
            return (
              <Card
                key={e.id}
                data-testid={`owner-emergency-card-${e.id}`}
                className={cn(
                  e.status === "open" && "border-danger/60 bg-danger-50/40",
                  e.status === "acknowledged" && "border-warning/50 bg-warning-50/30",
                )}
              >
                <CardContent className="space-y-3 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start gap-3">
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
                      <h3 className="text-base font-bold leading-snug text-foreground">
                        {t(`student.emergency.type.${e.type}` as Parameters<typeof t>[0])}
                        {" · "}
                        {view.studentName}
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                        <Avatar name={view.studentName} src={view.profile?.avatarUrl} size="xs" />
                        {view.rollNo !== "—" ? `${view.rollNo} · ` : ""}
                        {t("common.room")} {view.roomNumber} · {view.hostelName}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {e.escalatedAt ? (
                        <Badge tone="danger" data-testid={`owner-emergency-escalated-${e.id}`}>
                          <AlertTriangle className="size-3" aria-hidden="true" />
                          {t("owner.emergency.escalated")}
                        </Badge>
                      ) : null}
                      <Badge tone={STATUS_TONE[e.status]} size="md">
                        {t(`owner.emergency.status.${e.status}` as Parameters<typeof t>[0])}
                      </Badge>
                    </div>
                  </div>

                  {e.note ? (
                    <p className="rounded-xl bg-surface px-3.5 py-3 text-sm leading-relaxed text-foreground">
                      <span className="font-semibold">{t("owner.emergency.note")}: </span>
                      {e.note}
                    </p>
                  ) : null}

                  <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t("owner.emergency.raisedAt")}
                      </dt>
                      <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                        <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        {formatSmartDateTime(e.createdAt, now, tz, lang)}
                      </dd>
                    </div>
                    {e.acknowledgedAt ? (
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {t("owner.emergency.ackBy")}
                        </dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          {view.acknowledgedByName ?? "—"} · {formatSmartDateTime(e.acknowledgedAt, now, tz, lang)}
                        </dd>
                      </div>
                    ) : null}
                    {e.resolvedAt ? (
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {t("owner.emergency.resolvedBy")}
                        </dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          {view.resolvedByName ?? "—"} · {formatSmartDateTime(e.resolvedAt, now, tz, lang)}
                        </dd>
                      </div>
                    ) : null}
                  </dl>

                  {e.resolutionNote ? (
                    <p className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-foreground">
                      <CheckCheck className="mr-1.5 inline size-4 text-success-700" aria-hidden="true" />
                      {e.resolutionNote}
                    </p>
                  ) : null}

                  {isActive ? (
                    <div>
                      <Button
                        type="button"
                        variant="success"
                        size="md"
                        data-testid={`owner-resolve-${e.id}`}
                        onClick={() => openResolve(view)}
                      >
                        {t("owner.emergency.resolve")}
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        title={t("owner.emergency.resolve")}
        description={
          target
            ? `${target.studentName} · ${t(`student.emergency.type.${target.emergency.type}` as Parameters<typeof t>[0])} · ${target.hostelName}`
            : undefined
        }
        size="md"
        testId="owner-emergency-resolve-dialog"
        closeLabel={t("common.close")}
      >
        <div className="space-y-4">
          <TextAreaField
            id="owner-resolve-note"
            label={t("owner.emergency.resolveNote")}
            required
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (error) setError(null);
            }}
            error={error ?? undefined}
            maxLength={500}
            data-testid="owner-resolve-note"
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" size="md" onClick={() => setTarget(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="success"
              size="md"
              data-testid="owner-resolve-submit"
              onClick={submitResolve}
            >
              {t("owner.emergency.resolve")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
