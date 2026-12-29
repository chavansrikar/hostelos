"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  HeartPulse,
  PhoneCall,
  ShieldAlert,
  Siren,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChipGroup, TextAreaField } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Alert, PageHeader } from "@/components/ui/misc";
import {
  activeEmergencyOfStudent,
  emergencyViewsForProfile,
  profileName,
  studentByProfileId,
} from "@/lib/data/queries";
import type { EmergencyType } from "@/lib/domain/types";
import { EMERGENCY_TYPES } from "@/lib/domain/types";
import { formatDateTime, formatSmartDateTime } from "@/lib/domain/time";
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

export default function StudentEmergencyPage() {
  const { db, profile, t, lang, toast, perform } = useApp();
  const now = useNow();
  const [emergencyType, setEmergencyType] = useState<EmergencyType>("contact_warden");
  const [note, setNote] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!db || !profile) return null;
  const student = studentByProfileId(db, profile.id);
  if (!student) return null;
  const tz = db.institution.timezone;

  const active = activeEmergencyOfStudent(db, student.id);
  const history = emergencyViewsForProfile(db, profile.id);

  const statusLine = (status: "open" | "acknowledged" | "resolved", byName: string | null) => {
    if (status === "open") return t("student.emergency.status.open");
    return t(`student.emergency.status.${status}`, { name: byName ?? "—" });
  };

  const submit = () => {
    setError(null);
    if (!understood) {
      setError(t("student.emergency.understand"));
      return;
    }
    const result = perform(
      {
        type: "emergency.report",
        emergencyType,
        note: note.trim() || undefined,
      },
      { success: t("student.emergency.submitted"), suppressError: true },
    );
    if (!result.ok) {
      setError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
      return;
    }
    setNote("");
    setUnderstood(false);
    toast(t("student.emergency.reassurance"), "success");
  };

  return (
    <div className="space-y-4" data-testid="student-emergency-page">
      <Button asChild variant="ghost" size="md" className="-ml-2">
        <Link href="/student" data-testid="emergency-back">
          <ArrowLeft aria-hidden="true" /> {t("common.back")}
        </Link>
      </Button>

      <PageHeader
        title={
          <span className="inline-flex items-center gap-2">
            <Siren className="size-6 text-danger" aria-hidden="true" />
            {t("student.emergency.title")}
          </span>
        }
        description={t("student.emergency.subtitle")}
      />

      <Alert tone="danger" icon={TriangleAlert} data-testid="emergency-external-disclaimer">
        {t("student.emergency.noExternal")}
      </Alert>

      {active ? (
        <Card className="border-danger/50 bg-danger-50/40" data-testid="emergency-active">
          <CardContent className="space-y-3 p-4">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-danger text-white">
                {(() => {
                  const Icon = TYPE_ICONS[active.type];
                  return <Icon className="size-5" aria-hidden="true" />;
                })()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-bold text-foreground">
                  {t("student.emergency.activeTitle")}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">
                  {t(`student.emergency.type.${active.type}` as Parameters<typeof t>[0])}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("student.emergency.raisedAt")}: {formatSmartDateTime(active.createdAt, now, tz, lang)}
                </p>
              </div>
              <Badge tone={STATUS_TONE[active.status]} data-testid="emergency-active-status">
                {t(`student.emergency.status.${active.status}` as Parameters<typeof t>[0], {
                  name: active.acknowledgedBy ? profileName(db, active.acknowledgedBy) : "",
                })}
              </Badge>
            </div>
            {active.note ? (
              <p className="rounded-xl bg-surface px-3 py-2 text-sm leading-relaxed text-foreground">
                {active.note}
              </p>
            ) : null}
            <p className="text-sm leading-relaxed text-foreground">
              {statusLine(
                active.status,
                active.status === "acknowledged" && active.acknowledgedBy
                  ? profileName(db, active.acknowledgedBy)
                  : active.status === "resolved" && active.resolvedBy
                    ? profileName(db, active.resolvedBy)
                    : null,
              )}
            </p>
            {active.status === "open" ? (
              <p className="text-sm font-medium text-foreground" data-testid="emergency-waiting">
                {t("student.emergency.status.open")}
              </p>
            ) : null}
            {active.escalatedAt ? (
              <Alert tone="warning" icon={TriangleAlert} data-testid="emergency-escalated">
                {t("student.emergency.escalated")}
              </Alert>
            ) : null}
            <Alert tone="info" icon={CheckCircle2}>
              {t("student.emergency.reassurance")}
            </Alert>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t("student.emergency.notBlocked")}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-danger/40">
          <CardHeader>
            <CardTitle className="text-base">{t("student.emergency.typeLabel")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ChipGroup<EmergencyType>
              ariaLabel={t("student.emergency.typeLabel")}
              value={emergencyType}
              onChange={(value) => {
                setEmergencyType(value);
                setError(null);
              }}
              columns={2}
              testIdPrefix="emergency-type"
              options={EMERGENCY_TYPES.map((type) => {
                const Icon = TYPE_ICONS[type];
                return {
                  value: type,
                  label: t(`student.emergency.type.${type}` as Parameters<typeof t>[0]),
                  hint: t(`student.emergency.type.${type}.hint` as Parameters<typeof t>[0]),
                  icon: <Icon className="size-5 text-danger" />,
                };
              })}
            />

            <TextAreaField
              id="emergency-note"
              label={t("student.emergency.note")}
              optional={t("common.optional")}
              placeholder={t("student.emergency.notePlaceholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              data-testid="emergency-note"
            />

            <div
              className={cn(
                "rounded-xl border-2 px-3 transition-colors",
                understood ? "border-danger/50 bg-danger-50/50" : "border-border bg-surface",
              )}
            >
              <Switch
                id="emergency-understand"
                data-testid="emergency-understand"
                checked={understood}
                onCheckedChange={(checked) => {
                  setUnderstood(checked);
                  setError(null);
                }}
                label={t("student.emergency.understand")}
                description={t("student.emergency.noExternal")}
              />
            </div>

            {error ? (
              <Alert tone="danger" icon={TriangleAlert} data-testid="emergency-error">
                {error}
              </Alert>
            ) : null}

            <Button
              type="button"
              variant="danger"
              size="xl"
              className="w-full"
              data-testid="emergency-submit"
              onClick={submit}
            >
              <Siren aria-hidden="true" /> {t("student.emergency.submit")}
            </Button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t("student.emergency.notBlocked")}
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="size-4 text-brand" aria-hidden="true" />
            {t("student.emergency.history")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground" data-testid="emergency-history-empty">
              {t("student.emergency.emptyHistory")}
            </p>
          ) : (
            <ul className="space-y-2" data-testid="emergency-history">
              {history.map((view) => {
                const e = view.emergency;
                return (
                  <li
                    key={e.id}
                    className="rounded-xl border border-border bg-surface px-3.5 py-3"
                    data-testid={`emergency-history-${e.id}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {t(`student.emergency.type.${e.type}` as Parameters<typeof t>[0])}
                      </span>
                      <Badge tone={STATUS_TONE[e.status]}>
                        {e.status === "open"
                          ? t("warden.emergency.status.open")
                          : e.status === "acknowledged"
                            ? t("warden.emergency.status.acknowledged")
                            : t("warden.emergency.status.resolved")}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDateTime(e.createdAt, tz, lang)}
                    </p>
                    {e.note ? <p className="mt-1 text-sm leading-relaxed text-foreground">{e.note}</p> : null}
                    {e.resolvedBy ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("student.emergency.status.resolved", { name: profileName(db, e.resolvedBy) })}
                        {e.resolutionNote ? ` · ${e.resolutionNote}` : ""}
                      </p>
                    ) : e.acknowledgedBy ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("student.emergency.status.acknowledged", { name: profileName(db, e.acknowledgedBy) })}
                      </p>
                    ) : null}
                    {e.escalatedAt ? (
                      <p className="mt-1 text-xs font-medium text-warning">{t("student.emergency.escalated")}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
