"use client";

import { useMemo } from "react";
import {
  Activity,
  Building2,
  Clock,
  DoorOpen,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { PatternsSection, WatchtowerSection } from "@/components/shared/operations-intel";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { computeOverview, getHostelSummaries } from "@/lib/domain/analytics";
import { formatSmartDateTime } from "@/lib/domain/time";
import { auditActionLabel, distributionLabel, hostelTypeLabel, roleLabel } from "@/i18n";
import {
  announcementsForProfile,
  emergencyViewsForProfile,
  enrichRequests,
  requestsForProfile,
} from "@/lib/data/queries";

function emergencyStatusLabel(status: string, t: ReturnType<typeof useApp>["t"]): string {
  if (status === "open") return t("owner.emergency.status.open");
  if (status === "acknowledged") return t("owner.emergency.status.acknowledged");
  return t("owner.emergency.status.resolved");
}

export default function MonitorPage() {
  const { db, profile, t, lang, state } = useApp();
  const now = useNow(30_000);

  const data = useMemo(() => {
    if (!db || !profile) return null;
    const overview = computeOverview(db, now);
    const hostels = getHostelSummaries(db, now);
    const requests = enrichRequests(db, requestsForProfile(db, profile.id)).sort((a, b) => {
      const aAt = a.request.submittedAt ?? a.request.createdAt;
      const bAt = b.request.submittedAt ?? b.request.createdAt;
      return bAt.localeCompare(aAt);
    });
    const emergencies = emergencyViewsForProfile(db, profile.id);
    const opens = emergencies.filter((e) => e.emergency.status !== "resolved").length;
    const audit = [...db.auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
    const announcements = announcementsForProfile(db, profile.id).slice(0, 8);
    return { overview, hostels, requests, emergencies, opens, audit, announcements };
  }, [db, profile, now]);

  if (!db || !data) return null;
  const tz = db.institution.timezone;
  const { overview, hostels, requests, emergencies, opens, audit, announcements } = data;
  const activeRequests = requests.filter(
    (r) => !["RETURNED", "REJECTED", "CANCELLED"].includes(r.request.state),
  );

  return (
    <div className="space-y-6" data-testid="monitor-page">
      <PageHeader
        title={t("monitor.title")}
        description={t("monitor.subtitle")}
        actions={<Badge tone="info">{t("monitor.readOnly")}</Badge>}
      />

      <Alert tone="info" icon={ShieldCheck} data-testid="monitor-readonly-notice">
        {t("monitor.noWrites")}
        {state.backend === "neon" ? ` ${t("monitor.refresh")}` : ""}
      </Alert>

      <section aria-label={t("monitor.hostels")}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          <StatCard label={t("monitor.students")} value={overview.totalStudents} icon={Users} testId="monitor-kpi-students" />
          <StatCard label={t("nav.hostels")} value={overview.totalHostels} icon={Building2} testId="monitor-kpi-hostels" />
          <StatCard label={t("kpi.inside")} value={overview.inside} tone="success" icon={Users} testId="monitor-kpi-inside" />
          <StatCard label={t("kpi.outside")} value={overview.outside} tone="info" icon={DoorOpen} testId="monitor-kpi-outside" />
          <StatCard label={t("kpi.pending")} value={overview.pending} tone="warning" icon={Clock} testId="monitor-kpi-pending" />
          <StatCard label={t("kpi.overdue")} value={overview.overdue} tone="danger" icon={TriangleAlert} testId="monitor-kpi-overdue" />
          <StatCard label={t("monitor.emergencies")} value={opens} tone={opens ? "danger" : "neutral"} icon={ShieldAlert} testId="monitor-kpi-emergencies" />
        </div>
      </section>

      <WatchtowerSection db={db} now={now} />

      <PatternsSection db={db} now={now} />

      <section className="space-y-3" data-testid="monitor-hostels">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <Building2 className="size-5 text-brand" aria-hidden="true" />
          {t("monitor.hostels")}
        </h2>
        <TableWrap label={t("monitor.hostels")}>
          <Table>
            <THead>
              <TR>
                <TH>{t("nav.hostels")}</TH>
                <TH>{t("common.warden")}</TH>
                <TH className="text-right">{t("monitor.students")}</TH>
                <TH className="text-right">{t("kpi.outside")}</TH>
                <TH className="text-right">{t("kpi.pending")}</TH>
                <TH className="text-right">{t("kpi.overdue")}</TH>
                <TH className="text-right">{t("kpi.occupancy")}</TH>
              </TR>
            </THead>
            <TBody>
              {hostels.map((h) => (
                <TR key={h.hostelId} data-testid={`monitor-hostel-${h.code}`}>
                  <TD>
                    <span className="block font-semibold text-foreground">{h.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {h.code} · {hostelTypeLabel(h.type, t)}
                    </span>
                  </TD>
                  <TD className="text-muted-foreground">{h.wardenNames.join(", ") || "—"}</TD>
                  <TD className="tabular text-right">{h.students}</TD>
                  <TD className="tabular text-right">{h.outside}</TD>
                  <TD className="tabular text-right">{h.pending}</TD>
                  <TD className="tabular text-right">{h.overdue}</TD>
                  <TD className="tabular text-right">{h.occupancyPct}%</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      </section>

      <section className="space-y-3" data-testid="monitor-requests">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <Activity className="size-5 text-brand" aria-hidden="true" />
          {t("monitor.requests")}
        </h2>
        <Card>
          <CardContent className="p-0">
            {activeRequests.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">{t("monitor.empty")}</p>
            ) : (
              <TableWrap label={t("monitor.requests")}>
                <Table>
                  <THead>
                    <TR>
                      <TH>{t("nav.students")}</TH>
                      <TH>{t("nav.hostels")}</TH>
                      <TH>{t("student.new.destination")}</TH>
                      <TH>{t("common.status")}</TH>
                      <TH>{t("common.expectedReturn")}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {activeRequests.slice(0, 15).map((v) => (
                      <TR key={v.request.id} data-testid={`monitor-request-${v.request.id}`}>
                        <TD>
                          <span className="block font-semibold text-foreground">{v.studentName}</span>
                          <span className="text-xs text-muted-foreground">
                            {v.rollNo} · {v.roomNumber}
                          </span>
                          {v.participants.length > 1 ? (
                            <Badge tone="brand" className="mt-1" data-testid={`monitor-group-badge-${v.request.id}`}>
                              {t("group.badge", { count: v.participants.length })}
                            </Badge>
                          ) : null}
                        </TD>
                        <TD>{v.hostelName}</TD>
                        <TD>{v.request.destination}</TD>
                        <TD>
                          <StatusBadge state={v.request.state} short />
                        </TD>
                        <TD className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatSmartDateTime(v.request.expectedReturnAt, now, tz, lang)}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3" data-testid="monitor-emergencies">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
            <ShieldAlert className="size-5 text-danger" aria-hidden="true" />
            {t("monitor.emergencies")}
          </h2>
          {emergencies.length === 0 ? (
            <EmptyState icon={ShieldAlert} title={t("monitor.empty")} />
          ) : (
            <ul className="space-y-2">
              {emergencies.slice(0, 10).map((v) => (
                <li
                  key={v.emergency.id}
                  className="rounded-xl border border-border bg-surface px-4 py-3"
                  data-testid={`monitor-emergency-${v.emergency.id}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {v.studentName} · {v.hostelName}
                    </span>
                    <Badge
                      tone={
                        v.emergency.status === "open"
                          ? "danger"
                          : v.emergency.status === "acknowledged"
                            ? "warning"
                            : "success"
                      }
                    >
                      {emergencyStatusLabel(v.emergency.status, t)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {distributionLabel(v.emergency.type, t, "emergency")} ·{" "}
                    {formatSmartDateTime(v.emergency.createdAt, now, tz, lang)}
                    {v.emergency.note ? ` · ${v.emergency.note}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3" data-testid="monitor-announcements">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
            <ScrollText className="size-5 text-brand" aria-hidden="true" />
            {t("monitor.announcements")}
          </h2>
          {announcements.length === 0 ? (
            <EmptyState icon={ScrollText} title={t("monitor.empty")} />
          ) : (
            <ul className="space-y-2">
              {announcements.map((a) => (
                <li key={a.id} className="rounded-xl border border-border bg-surface px-4 py-3">
                  <p className="text-sm font-semibold text-foreground">{a.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{a.body}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {formatSmartDateTime(a.createdAt, now, tz, lang)}
                    {a.pinned ? " · 📌" : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="space-y-3" data-testid="monitor-audit">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <ScrollText className="size-5 text-brand" aria-hidden="true" />
          {t("monitor.audit")}
        </h2>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">{t("owner.audit.title")}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TableWrap label={t("monitor.audit")}>
              <Table>
                <THead>
                  <TR>
                    <TH>{t("owner.audit.time")}</TH>
                    <TH>{t("owner.audit.actor")}</TH>
                    <TH>{t("owner.audit.action")}</TH>
                    <TH>{t("owner.audit.summary")}</TH>
                  </TR>
                </THead>
                <TBody>
                  {audit.map((a) => (
                    <TR key={a.id}>
                      <TD className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatSmartDateTime(a.createdAt, now, tz, lang)}
                      </TD>
                      <TD className="text-xs">
                        {a.actorName} <span className="text-muted-foreground">({roleLabel(a.actorRole, t)})</span>
                      </TD>
                      <TD className="text-xs">{auditActionLabel(a.action, t)}</TD>
                      <TD className="text-xs">{a.summary}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
