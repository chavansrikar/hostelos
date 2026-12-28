"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  Clock,
  DoorOpen,
  FileText,
  LogIn,
  ScrollText,
  Settings,
  ShieldCheck,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { computeAlerts, computeOverview, getHostelSummaries } from "@/lib/domain/analytics";
import { formatSmartDateTime } from "@/lib/domain/time";

export default function OwnerOverviewPage() {
  const { db, t, lang } = useApp();
  const now = useNow();
  if (!db) return null;
  const tz = db.institution.timezone;
  const overview = computeOverview(db, now);
  const alerts = computeAlerts(db, now);
  const summaries = getHostelSummaries(db, now);
  const recentAudit = [...db.auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);

  return (
    <div className="space-y-6" data-testid="owner-overview-page">
      <PageHeader title={t("owner.overview.title")} description={t("owner.overview.subtitle")} />

      <section aria-label={t("owner.overview.kpis")}>
        <h2 className="mb-3 text-base font-semibold text-foreground">{t("owner.overview.kpis")}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label={t("kpi.totalStudents")} value={overview.totalStudents} icon={Users} testId="kpi-students" />
          <StatCard label={t("kpi.hostels")} value={overview.totalHostels} icon={Building2} testId="kpi-hostels" />
          <StatCard label={t("kpi.inside")} value={overview.inside} tone="success" icon={Users} testId="kpi-inside" />
          <StatCard label={t("kpi.outside")} value={overview.outside} tone="info" icon={DoorOpen} testId="kpi-outside" />
          <StatCard label={t("kpi.pending")} value={overview.pending} tone="warning" icon={Clock} testId="kpi-pending" />
          <StatCard label={t("kpi.overdue")} value={overview.overdue} tone="danger" icon={TriangleAlert} testId="kpi-overdue" />
          <StatCard
            label={t("kpi.approvedNotLeft")}
            value={overview.approvedNotLeft}
            tone="brand"
            icon={CalendarClock}
            testId="kpi-approved"
          />
          <StatCard
            label={t("kpi.returnPending")}
            value={overview.returnPending}
            tone="violet"
            icon={LogIn}
            testId="kpi-return-pending"
          />
          <StatCard
            label={t("kpi.todayDepartures")}
            value={overview.todayDepartures}
            tone="neutral"
            icon={DoorOpen}
            testId="kpi-departures"
          />
          <StatCard
            label={t("kpi.todayReturns")}
            value={overview.todayReturns}
            tone="success"
            icon={CalendarCheck}
            testId="kpi-returns"
          />
          <StatCard
            label={t("kpi.occupancy")}
            value={`${overview.bedOccupancyPct}%`}
            hint={`${overview.occupiedRooms}/${overview.totalRooms} ${t("kpi.rooms")}`}
            icon={Building2}
            testId="kpi-occupancy"
          />
          <StatCard label={t("kpi.wardens")} value={overview.totalWardens} icon={ShieldCheck} testId="kpi-wardens" />
          <StatCard
            label={t("kpi.emergencyPending")}
            value={overview.emergencyPending}
            tone={overview.emergencyPending > 0 ? "danger" : "neutral"}
            icon={TriangleAlert}
            testId="kpi-emergency"
          />
          <StatCard
            label={t("kpi.needsClarification")}
            value={overview.needsClarification}
            tone="warning"
            icon={ClipboardCheck}
            testId="kpi-clarification"
          />
          <StatCard label={t("kpi.todayRequests")} value={overview.todayRequests} icon={FileText} testId="kpi-today-requests" />
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">{t("owner.overview.alerts")}</CardTitle>
            <Badge tone={alerts.some((a) => a.tone === "danger") ? "danger" : alerts.length ? "warning" : "success"}>
              {alerts.length}
            </Badge>
          </CardHeader>
          <CardContent>
            {alerts.length === 0 ? (
              <p className="text-sm text-muted-foreground" data-testid="alerts-empty">
                {t("owner.overview.noAlerts")}
              </p>
            ) : (
              <ul className="space-y-2" data-testid="owner-alerts">
                {alerts.slice(0, 8).map((a) => {
                  const toneCls =
                    a.tone === "danger"
                      ? "border-danger/30 bg-danger-50/60"
                      : a.tone === "warning"
                        ? "border-warning/40 bg-warning-50/60"
                        : "border-info/30 bg-info-50/60";
                  const inner = (
                    <>
                      <span
                        className={`mt-0.5 size-2.5 shrink-0 rounded-full ${
                          a.tone === "danger" ? "bg-danger" : a.tone === "warning" ? "bg-warning" : "bg-info"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-foreground">{a.title}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{a.detail}</span>
                      </span>
                      {a.href ? <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
                    </>
                  );
                  return (
                    <li key={a.id} data-testid={`alert-${a.id}`} data-tone={a.tone}>
                      {a.href ? (
                        <Link
                          href={a.href}
                          className={`focus-ring flex items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-colors hover:brightness-[0.98] ${toneCls}`}
                        >
                          {inner}
                        </Link>
                      ) : (
                        <div className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 ${toneCls}`}>{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("owner.overview.quickTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            {[
              { href: "/owner/movement?filter=overdue", label: t("nav.movement"), icon: DoorOpen },
              { href: "/owner/analytics", label: t("nav.analytics"), icon: BarChart3 },
              { href: "/owner/reports", label: t("nav.reports"), icon: FileText },
              { href: "/owner/corrections", label: t("nav.corrections"), icon: ClipboardCheck },
              { href: "/owner/audit", label: t("nav.audit"), icon: ScrollText },
              { href: "/owner/settings", label: t("nav.settings"), icon: Settings },
            ].map((q) => {
              const Icon = q.icon;
              return (
                <Link
                  key={q.href}
                  href={q.href}
                  data-testid={`owner-quick-${q.href.split("/").pop()?.split("?")[0]}`}
                  className="focus-ring flex min-h-16 flex-col justify-center gap-1 rounded-xl border border-border bg-surface-2/50 px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-brand/40 hover:bg-brand-50/40"
                >
                  <Icon className="size-4 text-brand" aria-hidden="true" />
                  {q.label}
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="owner-hostel-activity">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="owner-hostel-activity" className="text-lg font-semibold text-foreground">
            {t("owner.overview.hostelActivity")}
          </h2>
          <Button asChild variant="ghost" size="sm">
            <Link href="/owner/hostels">{t("common.viewAll")}</Link>
          </Button>
        </div>
        {summaries.length === 0 ? (
          <EmptyState icon={Building2} title={t("owner.overview.noData")} />
        ) : (
          <TableWrap label={t("owner.overview.hostelActivity")}>
            <Table>
              <THead>
                <TR>
                  <TH>{t("common.hostel")}</TH>
                  <TH className="text-right">{t("common.students")}</TH>
                  <TH className="text-right">{t("kpi.outside")}</TH>
                  <TH className="text-right">{t("kpi.pending")}</TH>
                  <TH className="text-right">{t("kpi.overdue")}</TH>
                  <TH className="text-right">{t("kpi.todayDepartures")}</TH>
                  <TH className="text-right">{t("kpi.occupancy")}</TH>
                  <TH>{t("common.status")}</TH>
                  <TH className="text-right">{t("common.actions")}</TH>
                </TR>
              </THead>
              <TBody>
                {summaries.map((s) => (
                  <TR key={s.hostelId} data-testid={`overview-hostel-row-${s.hostelId}`}>
                    <TD>
                      <p className="font-semibold text-foreground">{s.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.code} · {s.wardenNames.join(", ") || "—"}
                      </p>
                    </TD>
                    <TD className="tabular text-right">{s.students}</TD>
                    <TD className="tabular text-right">{s.outside}</TD>
                    <TD className="tabular text-right">{s.pending}</TD>
                    <TD className="tabular text-right">
                      {s.overdue > 0 ? <span className="font-semibold text-danger">{s.overdue}</span> : 0}
                    </TD>
                    <TD className="tabular text-right">{s.todayDepartures}</TD>
                    <TD className="tabular text-right">{s.occupancyPct}%</TD>
                    <TD>
                      <Badge tone={s.status === "active" ? "success" : "neutral"}>
                        {s.status === "active" ? t("owner.hostels.active") : t("owner.hostels.archived")}
                      </Badge>
                    </TD>
                    <TD className="text-right">
                      <Button asChild variant="secondary" size="sm">
                        <Link href={`/owner/hostels/${s.hostelId}`} data-testid={`overview-hostel-open-${s.hostelId}`}>
                          {t("common.view")}
                        </Link>
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </section>

      <section aria-labelledby="owner-recent-activity">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="owner-recent-activity" className="text-lg font-semibold text-foreground">
            {t("owner.overview.recent")}
          </h2>
          <Button asChild variant="ghost" size="sm">
            <Link href="/owner/audit">{t("common.viewAll")}</Link>
          </Button>
        </div>
        <Card>
          <CardContent className="p-0">
            {recentAudit.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">{t("owner.overview.recentEmpty")}</p>
            ) : (
              <ul className="divide-y divide-border" data-testid="overview-recent-audit">
                {recentAudit.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-foreground">{a.summary}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {a.actorName} · {a.action}
                      </p>
                    </div>
                    <span className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatSmartDateTime(a.createdAt, now, tz, lang)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
