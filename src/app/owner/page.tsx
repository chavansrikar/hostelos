"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  Clock,
  DoorOpen,
  FileText,
  Lightbulb,
  ListChecks,
  LogIn,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { PatternsSection, WatchtowerSection } from "@/components/shared/operations-intel";
import { RangeFilter, useRangeState } from "@/components/shared/range-filter";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { computeAlerts, computeOverview, getHostelSummaries } from "@/lib/domain/analytics";
import {
  buildOwnerIntelligence,
  formatDelta,
  type MetricComparison,
} from "@/lib/domain/insights";
import { formatRangeLabel } from "@/lib/domain/ranges";
import { formatDuration, formatSmartDateTime } from "@/lib/domain/time";
import { auditActionLabel, distributionLabel } from "@/i18n";

const BAD_WHEN_UP = new Set([
  "overdueFlags",
  "lateReturns",
  "avgApprovalMinutes",
  "emergenciesReported",
]);

function comparisonTone(c: MetricComparison): BadgeTone {
  if (c.direction === "flat") return "neutral";
  const good = BAD_WHEN_UP.has(c.key) ? c.direction === "down" : c.direction === "up";
  return good ? "success" : "warning";
}

function BreakdownCard({
  title,
  icon: Icon,
  testId,
  children,
  footer,
}: {
  title: string;
  icon: typeof Activity;
  testId: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Card data-testid={testId} className="flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 text-brand" aria-hidden="true" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 space-y-2 text-sm">
        {children}
        {footer ? <div className="pt-1 text-xs">{footer}</div> : null}
      </CardContent>
    </Card>
  );
}

function StatLine({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="tabular text-sm font-semibold text-foreground">{value}</span>
    </div>
  );
}

export default function OwnerOverviewPage() {
  const { db, t, lang } = useApp();
  const now = useNow();
  const rangeState = useRangeState(now, db?.institution.timezone ?? "Asia/Kolkata", "last7");

  if (!db) return null;
  const tz = db.institution.timezone;
  const overview = computeOverview(db, now);
  const alerts = computeAlerts(db, now, t, lang);
  const summaries = getHostelSummaries(db, now);
  const recentAudit = [...db.auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  const intel = buildOwnerIntelligence(db, rangeState.range, now, undefined, t, lang);
  const { current, previous, range, comparisonRange, returnDelay, timeOutside, peaks, academic, repeats, weekdayWeekend, activeDays } = intel;

  return (
    <div className="space-y-6" data-testid="owner-overview-page">
      <PageHeader title={t("owner.overview.title")} description={t("owner.overview.subtitle")} />

      {/* ── Live operations (real-time, independent of the date filter) ── */}
      <section className="space-y-5" data-testid="owner-live-section" aria-labelledby="owner-live-heading">
        <div className="hos-command p-5 sm:p-6 lg:p-7">
          <div className="pointer-events-none absolute inset-0 overflow-hidden hos-decor" aria-hidden="true">
            <div className="hos-orb hos-orb-indigo -left-28 -top-32 size-80 opacity-40" />
            <div className="hos-orb hos-orb-cyan -right-24 top-8 size-72 opacity-35" />
          </div>

          <div className="relative">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="hos-eyebrow">{t("owner.overview.liveEyebrow")}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                  <h2
                    id="owner-live-heading"
                    className="hos-cmd-fg flex items-center gap-2.5 font-display text-2xl font-semibold tracking-tight sm:text-[1.75rem]"
                  >
                    <span className="hos-pulse-dot text-[#34d399]" aria-hidden="true" />
                    {t("owner.overview.liveTitle")}
                  </h2>
                  <Badge tone="success">{t("owner.overview.liveBadge")}</Badge>
                </div>
                <p className="hos-cmd-muted mt-2 max-w-2xl text-sm leading-relaxed">{t("owner.overview.liveSubtitle")}</p>
              </div>
              <span className="hos-chip hidden sm:inline-flex">{t("owner.overview.syncAuto")}</span>
            </div>

            <section aria-label={t("owner.overview.kpis")} className="mt-7">
              <h3 className="hos-cmd-muted font-mono text-[11px] font-semibold uppercase tracking-[0.16em]">
                {t("owner.overview.kpis")}
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <StatCard
                  variant="command"
                  label={t("kpi.inside")}
                  value={overview.inside}
                  tone="success"
                  icon={Users}
                  testId="kpi-inside"
                />
                <StatCard
                  variant="command"
                  label={t("kpi.outside")}
                  value={overview.outside}
                  tone="info"
                  icon={DoorOpen}
                  testId="kpi-outside"
                />
                <StatCard
                  variant="command"
                  label={t("kpi.pending")}
                  value={overview.pending}
                  tone="warning"
                  icon={Clock}
                  testId="kpi-pending"
                />
                <StatCard
                  variant="command"
                  label={t("kpi.overdue")}
                  value={overview.overdue}
                  tone="danger"
                  icon={TriangleAlert}
                  testId="kpi-overdue"
                />
              </div>
              <p className="hos-cmd-muted mt-3 text-xs leading-relaxed" data-testid="live-note">
                {t("owner.overview.liveNote")}
              </p>
            </section>

            <div className="mt-6 grid gap-4 xl:grid-cols-3">
              <div className="hos-cmd-panel xl:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
                  <h3 className="hos-cmd-fg font-display text-base font-semibold">{t("owner.overview.alerts")}</h3>
                  <Badge tone={alerts.some((a) => a.tone === "danger") ? "danger" : alerts.length ? "warning" : "success"}>
                    {alerts.length}
                  </Badge>
                </div>
                <div className="px-5 pb-5 pt-3">
                  {alerts.length === 0 ? (
                    <p className="hos-cmd-muted text-sm" data-testid="alerts-empty">
                      {t("owner.overview.noAlerts")}
                    </p>
                  ) : (
                    <ul className="space-y-2" data-testid="owner-alerts">
                      {alerts.slice(0, 8).map((a) => {
                        const inner = (
                          <>
                            <span
                              className={`mt-1 size-2.5 shrink-0 rounded-full ${
                                a.tone === "danger"
                                  ? "bg-[#fb7185]"
                                  : a.tone === "warning"
                                    ? "bg-[#fbbf24]"
                                    : "bg-[#67e8f9]"
                              }`}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="hos-cmd-fg block text-sm font-semibold">{a.title}</span>
                              <span className="hos-cmd-muted mt-0.5 block text-xs leading-relaxed">{a.detail}</span>
                            </span>
                            {a.href ? <ArrowRight className="hos-cmd-muted mt-1 size-4 shrink-0" aria-hidden="true" /> : null}
                          </>
                        );
                        return (
                          <li key={a.id} data-testid={`alert-${a.id}`} data-tone={a.tone}>
                            {a.href ? (
                              <Link
                                href={a.href}
                                data-tone={a.tone}
                                className="hos-cmd-alert focus-ring flex items-start gap-3 rounded-xl px-3.5 py-2.5"
                              >
                                {inner}
                              </Link>
                            ) : (
                              <div
                                data-tone={a.tone}
                                className="hos-cmd-alert flex items-start gap-3 rounded-xl px-3.5 py-2.5"
                              >
                                {inner}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              <div className="hos-cmd-panel">
                <div className="px-5 pt-5">
                  <h3 className="hos-cmd-fg font-display text-base font-semibold">{t("owner.overview.quickTitle")}</h3>
                </div>
                <div className="grid grid-cols-2 gap-2 p-5 pt-3">
                  {[
                    { href: "/owner/movement?filter=overdue", label: t("nav.movement"), icon: DoorOpen },
                    { href: "/owner/emergencies", label: t("nav.emergencies"), icon: ShieldAlert },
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
                        className="hos-cmd-link focus-ring flex min-h-16 flex-col justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold last:col-span-2"
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        {q.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" data-testid="owner-secondary-kpis">
          <StatCard
            variant="compact"
            label={t("kpi.totalStudents")}
            value={overview.totalStudents}
            icon={Users}
            testId="kpi-students"
          />
          <StatCard variant="compact" label={t("kpi.hostels")} value={overview.totalHostels} icon={Building2} testId="kpi-hostels" />
          <StatCard
            variant="compact"
            label={t("kpi.approvedNotLeft")}
            value={overview.approvedNotLeft}
            tone="brand"
            icon={CalendarClock}
            testId="kpi-approved"
          />
          <StatCard
            variant="compact"
            label={t("kpi.returnPending")}
            value={overview.returnPending}
            tone="violet"
            icon={LogIn}
            testId="kpi-return-pending"
          />
          <StatCard
            variant="compact"
            label={t("kpi.todayDepartures")}
            value={overview.todayDepartures}
            icon={DoorOpen}
            testId="kpi-departures"
          />
          <StatCard
            variant="compact"
            label={t("kpi.todayReturns")}
            value={overview.todayReturns}
            tone="success"
            icon={CalendarCheck}
            testId="kpi-returns"
          />
          <StatCard
            variant="compact"
            label={t("kpi.occupancy")}
            value={`${overview.bedOccupancyPct}%`}
            hint={`${overview.occupiedRooms}/${overview.totalRooms} ${t("kpi.rooms")}`}
            icon={Building2}
            testId="kpi-occupancy"
          />
          <StatCard variant="compact" label={t("kpi.wardens")} value={overview.totalWardens} icon={ShieldCheck} testId="kpi-wardens" />
          <StatCard
            variant="compact"
            label={t("kpi.emergencyPending")}
            value={overview.emergencyPending}
            tone={overview.emergencyPending > 0 ? "danger" : "neutral"}
            icon={TriangleAlert}
            testId="kpi-emergency"
          />
          <StatCard
            variant="compact"
            label={t("kpi.needsClarification")}
            value={overview.needsClarification}
            tone="warning"
            icon={ClipboardCheck}
            testId="kpi-clarification"
          />
          <StatCard
            variant="compact"
            label={t("kpi.todayRequests")}
            value={overview.todayRequests}
            icon={FileText}
            testId="kpi-today-requests"
            className="col-span-2"
          />
        </div>

        <section aria-labelledby="owner-hostel-activity">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 id="owner-hostel-activity" className="font-display text-base font-semibold text-foreground">
              {t("owner.overview.hostelActivity")}
            </h3>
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
            <h3 id="owner-recent-activity" className="font-display text-base font-semibold text-foreground">
              {t("owner.overview.recent")}
            </h3>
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
                          {a.actorName} · {auditActionLabel(a.action, t)}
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
      </section>

      {/* ── Watchtower digest & productive-time patterns ── */}
      <WatchtowerSection db={db} now={now} />

      <PatternsSection db={db} now={now} />

      {/* ── Historical intelligence (driven by the mandatory date filter) ── */}
      <section
        className="space-y-4 rounded-3xl border border-border bg-surface-2/30 p-4 sm:p-5"
        data-testid="owner-historical-section"
        aria-labelledby="owner-historical-heading"
      >
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">
            {t("owner.overview.historicalEyebrow")}
          </p>
          <h2 id="owner-historical-heading" className="mt-1.5 font-display text-xl font-semibold tracking-tight text-foreground">
            {t("owner.overview.historicalTitle")}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t("owner.overview.historicalSubtitle")}
          </p>
        </div>

        <RangeFilter
          preset={rangeState.preset}
          onPresetChange={rangeState.onPresetChange}
          customFrom={rangeState.customFrom}
          customTo={rangeState.customTo}
          onCustomFromChange={rangeState.onCustomFromChange}
          onCustomToChange={rangeState.onCustomToChange}
          range={range}
          tz={tz}
        />
        <p className="text-xs text-muted-foreground" data-testid="insight-period-summary">
          {t("range.comparison", {
            range: `${formatRangeLabel(comparisonRange, tz, lang, t)} (${comparisonRange.fromKey} → ${comparisonRange.toKey})`,
          })}
        </p>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="insight-period-kpis">
          <StatCard
            label={t("owner.overview.requests")}
            value={current.requests}
            hint={formatDelta(intel.comparisons.find((c) => c.key === "requests")!, t)}
            icon={FileText}
            testId="insight-kpi-requests"
          />
          <StatCard
            label={t("owner.overview.departures")}
            value={current.departures}
            hint={formatDelta(intel.comparisons.find((c) => c.key === "departures")!, t)}
            tone="info"
            icon={DoorOpen}
            testId="insight-kpi-departures"
          />
          <StatCard
            label={t("owner.overview.returns")}
            value={current.returns}
            hint={formatDelta(intel.comparisons.find((c) => c.key === "returns")!, t)}
            tone="success"
            icon={CalendarCheck}
            testId="insight-kpi-returns"
          />
          <StatCard
            label={t("owner.overview.lateReturns")}
            value={`${returnDelay.late}/${returnDelay.returned}`}
            hint={t("owner.overview.lateSummary", {
              pct: returnDelay.latePct,
              minutes: returnDelay.avgDelayMinutes,
            })}
            tone={returnDelay.late > 0 ? "warning" : "success"}
            icon={Clock}
            testId="insight-kpi-late-returns"
          />
          <StatCard
            label={t("owner.overview.avgTimeOutside")}
            value={formatDuration(timeOutside.avgMinutes, lang)}
            hint={`${t("owner.overview.completedTrips")}: ${timeOutside.trips}`}
            icon={LogIn}
            testId="insight-kpi-avg-outside"
          />
          <StatCard
            label={t("owner.overview.avgApproval")}
            value={current.avgApprovalMinutes}
            hint={`${t("owner.analytics.approvalRate")}: ${current.approvalRatePct}%`}
            icon={CalendarClock}
            testId="insight-kpi-avg-approval"
          />
          <StatCard
            label={t("owner.overview.academicShare")}
            value={`${current.academicPct}%`}
            hint={`${academic.academic} / ${current.requests}`}
            tone="brand"
            icon={BarChart3}
            testId="insight-kpi-academic"
          />
          <StatCard
            label={t("owner.overview.openEmergencies")}
            value={intel.openEmergenciesNow}
            hint={`${t("owner.overview.emergencies")}: ${current.emergenciesReported}`}
            tone={intel.openEmergenciesNow > 0 ? "danger" : "neutral"}
            icon={TriangleAlert}
            testId="insight-kpi-emergencies"
          />
        </div>

        <div className="grid gap-5 xl:grid-cols-2">
          <Card data-testid="insight-comparisons" className="min-w-0">
            <CardHeader>
              <CardTitle className="text-base">{t("owner.overview.comparison")}</CardTitle>
              <p className="text-xs text-muted-foreground">
                {formatRangeLabel(range, tz, lang, t)} {t("common.versus")}{" "}
                {formatRangeLabel(comparisonRange, tz, lang, t)}
              </p>
            </CardHeader>
            <CardContent className="p-0">
              <TableWrap label={t("owner.overview.comparison")}>
                <Table>
                  <THead>
                    <TR>
                      <TH>{t("owner.overview.metric")}</TH>
                      <TH className="text-right">{t("owner.overview.thisPeriod")}</TH>
                      <TH className="text-right">{t("owner.overview.previousPeriod")}</TH>
                      <TH className="text-right">{t("owner.overview.change")}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {intel.comparisons.map((c) => (
                      <TR key={c.key} data-testid={`insight-metric-${c.key}`}>
                        <TD className="font-medium text-foreground">{c.label}</TD>
                        <TD className="tabular text-right font-semibold">{c.current}</TD>
                        <TD className="tabular text-right text-muted-foreground">{c.previous}</TD>
                        <TD className="text-right">
                          <Badge tone={comparisonTone(c)}>
                            {c.deltaPct === null
                              ? t("owner.overview.newBadge")
                              : c.deltaPct === 0
                                ? "0%"
                                : `${c.deltaPct > 0 ? "+" : ""}${c.deltaPct}%`}
                          </Badge>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            </CardContent>
          </Card>

          <Card data-testid="insight-list-card" className="min-w-0">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lightbulb className="size-4 text-warning" aria-hidden="true" />
                {t("owner.overview.intelligence")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {intel.insights.length === 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="insight-empty">
                  {t("owner.overview.noInsights")}
                </p>
              ) : (
                <ul className="space-y-2.5" data-testid="insight-list">
                  {intel.insights.map((insight) => (
                    <li
                      key={insight.id}
                      data-testid={`insight-${insight.id}`}
                      data-tone={insight.tone}
                      className="rounded-xl border border-border bg-surface px-3.5 py-2.5"
                    >
                      <p className="text-sm font-semibold leading-snug text-foreground">{insight.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{insight.detail}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <Card data-testid="action-list-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecks className="size-4 text-brand" aria-hidden="true" />
              {t("owner.overview.actions")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {intel.actions.length === 0 ? (
              <p className="text-sm text-muted-foreground" data-testid="action-empty">
                {t("owner.overview.noActions")}
              </p>
            ) : (
              <ul className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3" data-testid="action-list">
                {intel.actions.map((action) => {
                  const toneCls =
                    action.tone === "danger"
                      ? "border-danger/40 bg-danger-50/60"
                      : action.tone === "warning"
                        ? "border-warning/40 bg-warning-50/60"
                        : action.tone === "info"
                          ? "border-info/30 bg-info-50/60"
                          : "border-border bg-surface";
                  const body = (
                    <>
                      <span className="block text-sm font-semibold leading-snug text-foreground">{action.title}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{action.detail}</span>
                    </>
                  );
                  return (
                    <li key={action.id} data-testid={`action-${action.id}`} data-tone={action.tone}>
                      {action.href ? (
                        <Link
                          href={action.href}
                          className={`focus-ring flex h-full items-start gap-2 rounded-xl border px-3.5 py-2.5 transition-colors hover:brightness-[0.98] ${toneCls}`}
                        >
                          <span className="min-w-0 flex-1">{body}</span>
                          <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        </Link>
                      ) : (
                        <div className={`flex h-full items-start rounded-xl border px-3.5 py-2.5 ${toneCls}`}>{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" data-testid="insight-breakdown">
          <BreakdownCard title={t("owner.overview.academicSplit")} icon={BarChart3} testId="insight-academic">
            <StatLine label={t("owner.analytics.academic")} value={`${academic.academic} (${academic.academicPct}%)`} />
            <StatLine label={t("owner.analytics.nonAcademic")} value={academic.other} />
            {academic.bySubcategory.length > 0 ? (
              <div className="space-y-1 border-t border-border pt-2">
                {academic.bySubcategory.slice(0, 4).map((s) => (
                  <StatLine
                    key={s.subcategory}
                    label={distributionLabel(s.subcategory, t, "subcategory")}
                    value={s.count}
                  />
                ))}
              </div>
            ) : null}
          </BreakdownCard>

          <BreakdownCard title={t("owner.overview.peaks")} icon={Clock} testId="insight-peaks">
            {peaks.peakDeparture || peaks.peakReturn ? (
              <>
                <StatLine
                  label={t("owner.overview.peakDeparture")}
                  value={peaks.peakDeparture ? `${peaks.peakDeparture.label} (${peaks.peakDeparture.count})` : "—"}
                />
                <StatLine
                  label={t("owner.overview.peakReturn")}
                  value={peaks.peakReturn ? `${peaks.peakReturn.label} (${peaks.peakReturn.count})` : "—"}
                />
              </>
            ) : (
              <p className="text-xs text-muted-foreground">{t("owner.analytics.noPeaks")}</p>
            )}
          </BreakdownCard>

          <BreakdownCard title={t("owner.overview.weekdayWeekend")} icon={CalendarCheck} testId="insight-weekday-weekend">
            <StatLine
              label={t("owner.overview.weekday")}
              value={`${weekdayWeekend.weekdayRequestsPerDay} ${t("owner.overview.requestsPerDay")}`}
            />
            <StatLine
              label={t("owner.overview.weekend")}
              value={`${weekdayWeekend.weekendRequestsPerDay} ${t("owner.overview.requestsPerDay")}`}
            />
            <p className="text-[11px] text-muted-foreground">
              {t("owner.overview.weekdayBreakdown", {
                weekdayRequests: weekdayWeekend.weekday.requests,
                weekdayDays: weekdayWeekend.weekday.days,
                weekendRequests: weekdayWeekend.weekend.requests,
                weekendDays: weekdayWeekend.weekend.days,
              })}
            </p>
          </BreakdownCard>

          <BreakdownCard title={t("owner.overview.activeDays")} icon={Activity} testId="insight-active-days">
            <p className="tabular text-2xl font-semibold text-foreground">
              {activeDays.activeDays}
              <span className="text-sm font-normal text-muted-foreground"> / {activeDays.totalDays}</span>
            </p>
            <StatLine label={t("owner.overview.uniqueStudents")} value={current.uniqueStudents} />
            <StatLine label={t("owner.overview.completedTrips")} value={timeOutside.trips} />
          </BreakdownCard>

          <BreakdownCard
            title={t("owner.overview.repeats")}
            icon={Users}
            testId="insight-repeats"
            footer={
              <Link href="/owner/analytics" className="focus-ring font-semibold text-brand hover:underline">
                {t("common.viewAll")} →
              </Link>
            }
          >
            <StatLine label={t("owner.overview.repeatStudents")} value={repeats.repeatStudents} />
            <StatLine
              label={t("owner.analytics.repeatRequests")}
              value={`${repeats.repeatRequests} / ${current.requests}`}
            />
            <StatLine label={t("owner.analytics.repeatHomeVisits")} value={repeats.repeatHomeVisits} />
            {repeats.top.length > 0 ? (
              <div className="space-y-1.5 border-t border-border pt-2">
                {repeats.top.slice(0, 3).map((r) => (
                  <div key={r.studentId} className="text-xs" data-testid={`insight-repeat-${r.studentId}`}>
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/owner/students/${r.studentId}`}
                        className="focus-ring truncate font-semibold text-brand hover:underline"
                      >
                        {r.name} · {r.rollNo}
                      </Link>
                      <span className="shrink-0 text-muted-foreground">
                        {t("owner.analytics.exits")}:{" "}
                        <span className="tabular font-semibold text-foreground">{r.count}</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      {t("owner.analytics.homeVisits")}: {r.homeVisits} · {t("owner.analytics.lastReason")}:{" "}
                      {r.latestReason}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{t("owner.analytics.noRepeats")}</p>
            )}
          </BreakdownCard>

          <BreakdownCard title={t("owner.analytics.timeOutsideTitle")} icon={LogIn} testId="insight-time-outside">
            <StatLine label={t("owner.analytics.avgTimeOutside")} value={timeOutside.avgMinutes} />
            <StatLine label={t("owner.analytics.median")} value={timeOutside.medianMinutes} />
            <StatLine label={t("owner.analytics.longest")} value={timeOutside.longestMinutes} />
            <StatLine label={t("owner.analytics.avgReturnDelay")} value={returnDelay.avgDelayMinutes} />
            <StatLine label={t("owner.analytics.maxReturnDelay")} value={returnDelay.maxDelayMinutes} />
          </BreakdownCard>

          <BreakdownCard
            title={t("owner.overview.pendingByWarden")}
            icon={ShieldCheck}
            testId="insight-pending-by-warden"
            footer={
              <Link href="/owner/wardens" className="focus-ring font-semibold text-brand hover:underline">
                {t("nav.wardens")} →
              </Link>
            }
          >
            {intel.pendingByWarden.filter((w) => w.pending > 0).length === 0 ? (
              <p className="text-xs text-muted-foreground">{t("owner.overview.noActions")}</p>
            ) : (
              <div className="space-y-1">
                {intel.pendingByWarden
                  .filter((w) => w.pending > 0)
                  .map((w) => (
                    <StatLine key={w.wardenId} label={w.wardenName} value={w.pending} />
                  ))}
              </div>
            )}
          </BreakdownCard>

          <BreakdownCard
            title={t("owner.overview.openEmergencies")}
            icon={ShieldAlert}
            testId="insight-open-emergencies"
            footer={
              <Link href="/owner/emergencies" className="focus-ring font-semibold text-brand hover:underline">
                {t("nav.emergencies")} →
              </Link>
            }
          >
            <p
              className={`tabular text-2xl font-semibold ${intel.openEmergenciesNow > 0 ? "text-danger" : "text-foreground"}`}
            >
              {intel.openEmergenciesNow}
            </p>
            <StatLine label={t("owner.overview.emergencies")} value={current.emergenciesReported} />
            <StatLine label={t("owner.overview.previousPeriod")} value={previous.emergenciesReported} />
          </BreakdownCard>
        </div>
      </section>
    </div>
  );
}
