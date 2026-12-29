"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  Clock,
  Lightbulb,
  PieChart as PieIcon,
  Repeat,
  ShieldCheck,
  Timer,
  TrendingUp,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useIsClient, useNow } from "@/components/hooks";
import { RangeFilter, useRangeState } from "@/components/shared/range-filter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import {
  getApprovalMetrics,
  getHostelSummaries,
  getLateReturnSummary,
  getOccupancyTrend,
  getReasonDistribution,
  getTrendSeriesRange,
} from "@/lib/domain/analytics";
import { buildOwnerIntelligence } from "@/lib/domain/insights";
import { formatRangeLabel } from "@/lib/domain/ranges";
import { formatSmartDateTime } from "@/lib/domain/time";

const COLORS = {
  brand: "#2f54eb",
  success: "#15803d",
  danger: "#b91c1c",
  warning: "#b45309",
  info: "#0e7490",
  violet: "#6d28d9",
};
const PIE_COLORS = [COLORS.brand, COLORS.success, COLORS.warning, COLORS.danger, COLORS.info, COLORS.violet, "#64748b", "#0f766e"];
const MAX_TREND_POINTS = 62;

type TableKey = "trend" | "occupancy" | "reasons";

export default function OwnerAnalyticsPage() {
  const { db, t, lang } = useApp();
  const now = useNow(60_000);
  const [tables, setTables] = useState<Record<TableKey, boolean>>({ trend: false, occupancy: false, reasons: false });
  const mounted = useIsClient();
  const rangeState = useRangeState(now, db?.institution.timezone ?? "Asia/Kolkata", "last30");

  if (!db) return null;
  const tz = db.institution.timezone;
  const { range } = rangeState;

  const trendAll = getTrendSeriesRange(db, range.from, range.to, undefined, lang);
  const trend = trendAll.length > MAX_TREND_POINTS ? trendAll.slice(-MAX_TREND_POINTS) : trendAll;
  const occupancy = getOccupancyTrend(db, now, 14, lang);
  const reasonDist = getReasonDistribution(db, range.from, range.to);
  const hostels = getHostelSummaries(db, now);
  const approval = getApprovalMetrics(db, range.from, range.to);
  const late = getLateReturnSummary(db, range.from, range.to);
  const intel = buildOwnerIntelligence(db, range, now, undefined, t, lang);
  const { academic, peaks, weekdayWeekend, repeats, timeOutside, returnDelay, rooms, departments, pendingByWarden } = intel;

  const reasonData = reasonDist.map((r) => ({
    name: t(`reason.${r.category}`),
    value: r.count,
    pct: r.pct,
  }));
  const hasReasons = reasonData.some((r) => r.value > 0);

  const peakData = peaks.departures.map((d, i) => ({
    label: d.label,
    departures: d.count,
    returns: peaks.returns[i]?.count ?? 0,
  }));
  const hasPeaks = peaks.peakDeparture !== null || peaks.peakReturn !== null;

  const toggleTable = (key: TableKey) => setTables((prev) => ({ ...prev, [key]: !prev[key] }));

  const trendSummary = t("owner.analytics.trendSummary", {
    requests: trend.reduce((s, p) => s + p.requests, 0),
    departures: trend.reduce((s, p) => s + p.departures, 0),
    returns: trend.reduce((s, p) => s + p.returns, 0),
    days: trend.length,
  });
  const occupancySummary = t("owner.analytics.occupancySummary", {
    from: occupancy[0]?.occupancyPct ?? 0,
    to: occupancy[occupancy.length - 1]?.occupancyPct ?? 0,
    days: occupancy.length,
  });
  const reasonSummary = reasonData.map((r) => `${r.name}: ${r.value}`).join(", ") || t("owner.analytics.noData");

  return (
    <div className="space-y-5" data-testid="owner-analytics-page">
      <PageHeader
        title={t("owner.analytics.title")}
        description={t("owner.analytics.subtitle")}
      />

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
      <p className="text-xs text-muted-foreground" data-testid="analytics-range-note">
        {formatRangeLabel(range, tz, lang, t)} ·{" "}
        {t("range.comparison", { range: formatRangeLabel(intel.comparisonRange, tz, lang, t) })}
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="analytics-approval-metrics">
        <StatCard
          label={t("owner.analytics.approvalRate")}
          value={`${approval.approvalRatePct}%`}
          hint={`${t("owner.analytics.approved")}: ${approval.approved} · ${t("owner.analytics.rejected")}: ${approval.rejected}`}
          tone="brand"
          icon={BarChart3}
          testId="metric-approval-rate"
        />
        <StatCard
          label={t("owner.analytics.avgApproval")}
          value={`${approval.avgApprovalMinutes} ${t("owner.analytics.minutes")}`}
          hint={`${t("kpi.pending")}: ${approval.pending}`}
          tone="info"
          icon={Clock}
          testId="metric-avg-approval"
        />
        <StatCard
          label={t("owner.analytics.lateCount")}
          value={late.late}
          hint={`${t("owner.analytics.returns")}: ${late.returned} · ${t("owner.analytics.lateRate")}: ${late.lateRatePct}%`}
          tone={late.late > 0 ? "danger" : "success"}
          icon={TrendingUp}
          testId="metric-late-returns"
        />
        <StatCard
          label={t("owner.analytics.onTime")}
          value={late.onTime}
          hint={`${t("owner.analytics.lateRate")}: ${late.lateRatePct}%`}
          tone="success"
          icon={Clock}
          testId="metric-on-time"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card data-testid="chart-trend">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="size-4 text-brand" aria-hidden="true" />
              {t("owner.analytics.trendTitle")}
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="analytics-view-table"
              aria-expanded={tables.trend}
              onClick={() => toggleTable("trend")}
            >
              {tables.trend ? t("owner.analytics.hideTable") : t("owner.analytics.viewTable")}
            </Button>
          </CardHeader>
          <CardContent>
            <figure aria-label={t("owner.analytics.trendTitle")} aria-describedby="trend-summary">
              <div className="h-[280px] w-full" data-testid="trend-chart-canvas">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trend} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ee" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={16} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line type="monotone" dataKey="requests" name={t("owner.analytics.requests")} stroke={COLORS.brand} strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="departures" name={t("report.departures")} stroke={COLORS.success} strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="returns" name={t("report.returns")} stroke={COLORS.info} strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : null}
              </div>
              <figcaption id="trend-summary" className="mt-2 text-xs text-muted-foreground">
                {t("owner.analytics.chartSummary")}: {trendSummary}
              </figcaption>
            </figure>
            {tables.trend ? (
              <TableWrap label={t("owner.analytics.trendTitle")} className="mt-3">
                <div className="max-h-80 overflow-y-auto">
                  <Table data-testid="analytics-table-trend">
                    <THead>
                      <TR>
                        <TH>{t("common.date")}</TH>
                        <TH className="text-right">{t("owner.analytics.requests")}</TH>
                        <TH className="text-right">{t("report.departures")}</TH>
                        <TH className="text-right">{t("report.returns")}</TH>
                        <TH className="text-right">{t("kpi.overdue")}</TH>
                      </TR>
                    </THead>
                    <TBody>
                      {trend.map((p) => (
                        <TR key={p.date}>
                          <TD>{p.label}</TD>
                          <TD className="tabular text-right">{p.requests}</TD>
                          <TD className="tabular text-right">{p.departures}</TD>
                          <TD className="tabular text-right">{p.returns}</TD>
                          <TD className="tabular text-right">{p.overdue}</TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </div>
              </TableWrap>
            ) : null}
          </CardContent>
        </Card>

        <Card data-testid="chart-occupancy">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="size-4 text-brand" aria-hidden="true" />
              {t("owner.analytics.occupancyTitle")}
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="analytics-view-table-occupancy"
              aria-expanded={tables.occupancy}
              onClick={() => toggleTable("occupancy")}
            >
              {tables.occupancy ? t("owner.analytics.hideTable") : t("owner.analytics.viewTable")}
            </Button>
          </CardHeader>
          <CardContent>
            <p className="mb-2 text-xs text-muted-foreground">{t("owner.analytics.occupancyLive")}</p>
            <figure aria-label={t("owner.analytics.occupancyTitle")} aria-describedby="occupancy-summary">
              <div className="h-[280px] w-full" data-testid="occupancy-chart-canvas">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={occupancy} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ee" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={16} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="occupancyPct" name={`${t("owner.analytics.occupancyTitle")} %`} fill={COLORS.brand} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : null}
              </div>
              <figcaption id="occupancy-summary" className="mt-2 text-xs text-muted-foreground">
                {t("owner.analytics.chartSummary")}: {occupancySummary}
              </figcaption>
            </figure>
            {tables.occupancy ? (
              <TableWrap label={t("owner.analytics.occupancyTitle")} className="mt-3">
                <div className="max-h-80 overflow-y-auto">
                  <Table data-testid="analytics-table-occupancy">
                    <THead>
                      <TR>
                        <TH>{t("common.date")}</TH>
                        <TH className="text-right">{t("kpi.occupancy")} %</TH>
                        <TH className="text-right">{t("kpi.outside")}</TH>
                      </TR>
                    </THead>
                    <TBody>
                      {occupancy.map((p) => (
                        <TR key={p.date}>
                          <TD>{p.label}</TD>
                          <TD className="tabular text-right">{p.occupancyPct}%</TD>
                          <TD className="tabular text-right">{p.outside}</TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </div>
              </TableWrap>
            ) : null}
          </CardContent>
        </Card>

        <Card data-testid="chart-reasons">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <PieIcon className="size-4 text-brand" aria-hidden="true" />
              {t("owner.analytics.reasonsTitle")}
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="analytics-view-table-reasons"
              aria-expanded={tables.reasons}
              onClick={() => toggleTable("reasons")}
            >
              {tables.reasons ? t("owner.analytics.hideTable") : t("owner.analytics.viewTable")}
            </Button>
          </CardHeader>
          <CardContent>
            {!hasReasons ? (
              <EmptyState icon={PieIcon} title={t("owner.analytics.noRequests")} />
            ) : (
              <>
                <figure aria-label={t("owner.analytics.reasonsTitle")} aria-describedby="reasons-summary">
                  <div className="h-[260px] w-full" data-testid="reasons-chart-canvas">
                    {mounted ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={reasonData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={92} paddingAngle={2}>
                            {reasonData.map((entry, i) => (
                              <Cell key={entry.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : null}
                  </div>
                  <figcaption id="reasons-summary" className="mt-2 text-xs text-muted-foreground">
                    {t("owner.analytics.chartSummary")}: {reasonSummary}
                  </figcaption>
                </figure>
                {tables.reasons ? (
                  <TableWrap label={t("owner.analytics.reasonsTitle")} className="mt-3">
                    <Table data-testid="analytics-table-reasons">
                      <THead>
                        <TR>
                          <TH>{t("common.reason")}</TH>
                          <TH className="text-right">{t("owner.analytics.requests")}</TH>
                          <TH className="text-right">{t("owner.analytics.share")}</TH>
                        </TR>
                      </THead>
                      <TBody>
                        {reasonData.map((r, i) => (
                          <TR key={r.name}>
                            <TD>
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className="size-2.5 rounded-full"
                                  style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                                  aria-hidden="true"
                                />
                                {r.name}
                              </span>
                            </TD>
                            <TD className="tabular text-right">{r.value}</TD>
                            <TD className="tabular text-right">{r.pct}%</TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  </TableWrap>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>

        <Card data-testid="chart-academic">
          <CardHeader>
            <CardTitle className="text-base">{t("owner.analytics.academicTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-brand/20 bg-brand-50/60 p-3">
                <p className="text-xs font-medium text-muted-foreground">{t("owner.analytics.academic")}</p>
                <p className="tabular mt-1 text-2xl font-semibold text-foreground">{academic.academic}</p>
                <p className="text-xs text-muted-foreground">{academic.academicPct}%</p>
              </div>
              <div className="rounded-xl border border-border bg-surface-2/60 p-3">
                <p className="text-xs font-medium text-muted-foreground">{t("owner.analytics.nonAcademic")}</p>
                <p className="tabular mt-1 text-2xl font-semibold text-foreground">{academic.other}</p>
                <p className="text-xs text-muted-foreground">
                  {academic.total > 0 ? `${100 - academic.academicPct}%` : "—"}
                </p>
              </div>
            </div>
            {academic.bySubcategory.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("owner.analytics.noRequests")}</p>
            ) : (
              <TableWrap label={t("owner.analytics.subcategories")}>
                <Table data-testid="analytics-table-subcategories">
                  <THead>
                    <TR>
                      <TH>{t("owner.analytics.subcategories")}</TH>
                      <TH className="text-right">{t("owner.analytics.requests")}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {academic.bySubcategory.map((s) => (
                      <TR key={s.subcategory}>
                        <TD>{t(`subcategory.${s.subcategory}`)}</TD>
                        <TD className="tabular text-right">{s.count}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
          </CardContent>
        </Card>

        <Card data-testid="chart-peaks" className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="size-4 text-brand" aria-hidden="true" />
              {t("owner.analytics.peaksTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!hasPeaks ? (
              <EmptyState icon={Clock} title={t("owner.analytics.noPeaks")} />
            ) : (
              <>
                <div className="mb-3 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-surface-2/60 p-3">
                    <p className="text-xs font-medium text-muted-foreground">{t("owner.overview.peakDeparture")}</p>
                    <p className="tabular mt-1 text-xl font-semibold text-foreground">
                      {peaks.peakDeparture ? `${peaks.peakDeparture.label} · ${peaks.peakDeparture.count}` : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-surface-2/60 p-3">
                    <p className="text-xs font-medium text-muted-foreground">{t("owner.overview.peakReturn")}</p>
                    <p className="tabular mt-1 text-xl font-semibold text-foreground">
                      {peaks.peakReturn ? `${peaks.peakReturn.label} · ${peaks.peakReturn.count}` : "—"}
                    </p>
                  </div>
                </div>
                <div className="h-[240px] w-full" data-testid="peaks-chart-canvas">
                  {mounted ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={peakData} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ee" />
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={1} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="departures" name={t("owner.analytics.departure")} fill={COLORS.success} radius={[3, 3, 0, 0]} />
                        <Bar dataKey="returns" name={t("owner.analytics.ret")} fill={COLORS.info} radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : null}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card data-testid="chart-weekday-weekend">
          <CardHeader>
            <CardTitle className="text-base">{t("owner.analytics.weekdayWeekendTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <TableWrap label={t("owner.analytics.weekdayWeekendTitle")}>
              <Table>
                <THead>
                  <TR>
                    <TH>{t("owner.overview.metric")}</TH>
                    <TH className="text-right">{t("owner.overview.weekday")}</TH>
                    <TH className="text-right">{t("owner.overview.weekend")}</TH>
                  </TR>
                </THead>
                <TBody>
                  <TR>
                    <TD>{t("common.date")}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekday.days}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekend.days}</TD>
                  </TR>
                  <TR>
                    <TD>{t("owner.analytics.requests")}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekday.requests}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekend.requests}</TD>
                  </TR>
                  <TR>
                    <TD>{t("owner.overview.requestsPerDay")}</TD>
                    <TD className="tabular text-right font-semibold">{weekdayWeekend.weekdayRequestsPerDay}</TD>
                    <TD className="tabular text-right font-semibold">{weekdayWeekend.weekendRequestsPerDay}</TD>
                  </TR>
                  <TR>
                    <TD>{t("report.departures")}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekday.departures}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekend.departures}</TD>
                  </TR>
                  <TR>
                    <TD>{t("report.returns")}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekday.returns}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekend.returns}</TD>
                  </TR>
                  <TR>
                    <TD>{t("kpi.overdue")}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekday.overdue}</TD>
                    <TD className="tabular text-right">{weekdayWeekend.weekend.overdue}</TD>
                  </TR>
                </TBody>
              </Table>
            </TableWrap>
          </CardContent>
        </Card>

        <Card data-testid="chart-time-outside">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Timer className="size-4 text-brand" aria-hidden="true" />
              {t("owner.analytics.timeOutsideTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <TableWrap label={t("owner.analytics.timeOutsideTitle")}>
              <Table>
                <TBody>
                  <TR>
                    <TD>{t("owner.overview.completedTrips")}</TD>
                    <TD className="tabular text-right font-semibold">{timeOutside.trips}</TD>
                  </TR>
                  <TR>
                    <TD>{t("owner.analytics.avgTimeOutside")}</TD>
                    <TD className="tabular text-right font-semibold">{timeOutside.avgMinutes}</TD>
                  </TR>
                  <TR>
                    <TD>{t("owner.analytics.median")}</TD>
                    <TD className="tabular text-right">{timeOutside.medianMinutes}</TD>
                  </TR>
                  <TR>
                    <TD>{t("owner.analytics.longest")}</TD>
                    <TD className="tabular text-right">{timeOutside.longestMinutes}</TD>
                  </TR>
                  <TR>
                    <TD>{t("owner.overview.lateReturns")}</TD>
                    <TD className="tabular text-right font-semibold">
                      {returnDelay.late} / {returnDelay.returned} ({returnDelay.latePct}%)
                    </TD>
                  </TR>
                  <TR>
                    <TD>{t("owner.analytics.avgReturnDelay")}</TD>
                    <TD className="tabular text-right font-semibold">{returnDelay.avgDelayMinutes}</TD>
                  </TR>
                  <TR>
                    <TD>{t("owner.analytics.maxReturnDelay")}</TD>
                    <TD className="tabular text-right">{returnDelay.maxDelayMinutes}</TD>
                  </TR>
                </TBody>
              </Table>
            </TableWrap>
          </CardContent>
        </Card>

        <Card data-testid="chart-repeats" className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Repeat className="size-4 text-brand" aria-hidden="true" />
              {t("owner.analytics.repeatsTitle")}
            </CardTitle>
            <p className="text-xs text-muted-foreground">{t("owner.analytics.repeatHint")}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-surface-2/60 p-3">
                <p className="text-xs font-medium text-muted-foreground">{t("owner.analytics.repeatStudents")}</p>
                <p className="tabular mt-1 text-xl font-semibold text-foreground">{repeats.repeatStudents}</p>
              </div>
              <div className="rounded-xl border border-border bg-surface-2/60 p-3">
                <p className="text-xs font-medium text-muted-foreground">{t("owner.analytics.repeatRequests")}</p>
                <p className="tabular mt-1 text-xl font-semibold text-foreground">{repeats.repeatRequests}</p>
              </div>
              <div className="rounded-xl border border-border bg-surface-2/60 p-3">
                <p className="text-xs font-medium text-muted-foreground">{t("owner.analytics.repeatHomeVisits")}</p>
                <p className="tabular mt-1 text-xl font-semibold text-foreground">{repeats.repeatHomeVisits}</p>
              </div>
            </div>
            {repeats.top.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("owner.analytics.noRepeats")}</p>
            ) : (
              <TableWrap label={t("owner.analytics.repeatsTitle")}>
                <Table data-testid="analytics-table-repeats">
                  <THead>
                    <TR>
                      <TH>{t("common.student")}</TH>
                      <TH>{t("common.hostel")}</TH>
                      <TH className="text-right">{t("owner.analytics.exits")}</TH>
                      <TH className="text-right">{t("owner.analytics.homeVisits")}</TH>
                      <TH className="text-right">{t("owner.analytics.overdueExits")}</TH>
                      <TH>{t("owner.analytics.reasons")}</TH>
                      <TH>{t("owner.analytics.destinations")}</TH>
                      <TH>{t("owner.analytics.homeReasons")}</TH>
                      <TH>{t("owner.analytics.latestExit")}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {repeats.top.map((r) => (
                      <TR key={r.studentId} data-testid={`repeat-row-${r.studentId}`}>
                        <TD className="whitespace-nowrap">
                          <Link
                            href={`/owner/students/${r.studentId}`}
                            className="focus-ring font-medium text-brand hover:underline"
                          >
                            {r.name}
                          </Link>
                          <p className="text-xs text-muted-foreground">{r.rollNo}</p>
                        </TD>
                        <TD className="whitespace-nowrap text-sm">{r.hostelName}</TD>
                        <TD className="tabular text-right font-semibold">{r.count}</TD>
                        <TD className="tabular text-right">{r.homeVisits}</TD>
                        <TD className="tabular text-right">{r.overdueCount}</TD>
                        <TD className="min-w-56 text-xs">
                          {r.topCategory ? (
                            <span className="inline-flex rounded-full bg-surface-2 px-2 py-0.5 font-semibold text-foreground">
                              {t(`reason.${r.topCategory}`)} · {r.categoryBreakdown[0]?.count ?? 0}
                            </span>
                          ) : null}
                          {r.categoryBreakdown.length > 1 ? (
                            <p className="mt-1 text-muted-foreground">
                              {r.categoryBreakdown
                                .slice(1)
                                .map((c) => `${t(`reason.${c.category}`)} ${c.count}`)
                                .join(" · ")}
                            </p>
                          ) : null}
                          <p className="mt-1 text-muted-foreground">
                            <span className="font-medium text-foreground">{t("owner.analytics.lastReason")}:</span>{" "}
                            {r.latestReason}
                          </p>
                        </TD>
                        <TD className="min-w-44 text-xs">
                          <ul className="space-y-0.5">
                            {r.topDestinations.map((d) => (
                              <li key={d.destination} className="flex items-start justify-between gap-2">
                                <span className="text-foreground">{d.destination}</span>
                                <span className="tabular shrink-0 text-muted-foreground">×{d.count}</span>
                              </li>
                            ))}
                          </ul>
                        </TD>
                        <TD className="min-w-64 text-xs">
                          {r.homeReasons.length === 0 ? (
                            <span className="text-muted-foreground">{t("owner.analytics.noHomeVisits")}</span>
                          ) : (
                            <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                              {r.homeReasons.map((reason) => (
                                <li key={reason}>{reason}</li>
                              ))}
                            </ul>
                          )}
                        </TD>
                        <TD className="min-w-44 text-xs">
                          <p className="font-medium text-foreground">{r.latestDestination}</p>
                          <p className="mt-0.5 text-muted-foreground">
                            {formatSmartDateTime(r.lastRequestAt, now, tz, lang)}
                          </p>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
          </CardContent>
        </Card>

        <Card data-testid="chart-rooms">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-brand" aria-hidden="true" />
              {t("owner.analytics.roomsTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {rooms.length === 0 ? (
              <EmptyState title={t("owner.analytics.noRequests")} />
            ) : (
              <TableWrap label={t("owner.analytics.roomsTitle")}>
                <Table data-testid="analytics-table-rooms">
                  <THead>
                    <TR>
                      <TH>{t("owner.analytics.room")}</TH>
                      <TH>{t("common.hostel")}</TH>
                      <TH className="text-right">{t("common.students")}</TH>
                      <TH className="text-right">{t("owner.analytics.requests")}</TH>
                      <TH className="text-right">{t("kpi.overdue")}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {rooms.map((r) => (
                      <TR key={r.roomId}>
                        <TD className="font-semibold text-foreground">{r.roomNumber}</TD>
                        <TD>{r.hostelName}</TD>
                        <TD className="tabular text-right">{r.students}</TD>
                        <TD className="tabular text-right">{r.requests}</TD>
                        <TD className="tabular text-right">{r.overdue}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
          </CardContent>
        </Card>

        <Card data-testid="chart-departments-range">
          <CardHeader>
            <CardTitle className="text-base">{t("owner.analytics.deptsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {departments.length === 0 ? (
              <EmptyState title={t("owner.analytics.noData")} />
            ) : (
              <TableWrap label={t("owner.analytics.deptsTitle")}>
                <Table data-testid="analytics-table-departments">
                  <THead>
                    <TR>
                      <TH>{t("owner.analytics.dept")}</TH>
                      <TH className="text-right">{t("owner.analytics.students")}</TH>
                      <TH className="text-right">{t("owner.analytics.requestsCol")}</TH>
                      <TH className="text-right">{t("kpi.overdue")}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {departments.map((d) => (
                      <TR key={d.departmentId}>
                        <TD>
                          <p className="font-semibold text-foreground">{d.name}</p>
                          <p className="text-xs text-muted-foreground">{d.code}</p>
                        </TD>
                        <TD className="tabular text-right">{d.students}</TD>
                        <TD className="tabular text-right">{d.requests}</TD>
                        <TD className="tabular text-right">{d.overdue}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
          </CardContent>
        </Card>

        <Card data-testid="chart-pending-wardens">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
              {t("owner.analytics.pendingByWarden")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pendingByWarden.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("owner.overview.noData")}</p>
            ) : (
              <ul className="space-y-2" data-testid="analytics-warden-pending">
                {pendingByWarden.map((w) => (
                  <li
                    key={w.wardenId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold text-foreground">{w.wardenName}</span>
                      <span className="block text-xs text-muted-foreground">{w.hostelNames.join(", ") || "—"}</span>
                    </span>
                    <Badge tone={w.pending > 0 ? "warning" : "neutral"}>{w.pending}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card data-testid="chart-hostels">
          <CardHeader>
            <CardTitle className="text-base">{t("owner.analytics.hostelsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <TableWrap label={t("owner.analytics.hostelsTitle")}>
              <Table>
                <THead>
                  <TR>
                    <TH>{t("common.hostel")}</TH>
                    <TH className="text-right">{t("common.students")}</TH>
                    <TH className="text-right">{t("kpi.outside")}</TH>
                    <TH className="text-right">{t("kpi.pending")}</TH>
                    <TH className="text-right">{t("kpi.overdue")}</TH>
                    <TH className="text-right">{t("kpi.occupancy")}</TH>
                  </TR>
                </THead>
                <TBody>
                  {hostels.map((h) => (
                    <TR key={h.hostelId}>
                      <TD>
                        <p className="font-semibold text-foreground">{h.name}</p>
                        <p className="text-xs text-muted-foreground">{h.code}</p>
                      </TD>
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
          </CardContent>
        </Card>
      </div>

      <Card data-testid="analytics-insights-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lightbulb className="size-4 text-warning" aria-hidden="true" />
            {t("owner.overview.intelligence")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2.5 md:grid-cols-2" data-testid="analytics-insights">
            {intel.insights.map((insight) => (
              <li
                key={insight.id}
                data-testid={`analytics-insight-${insight.id}`}
                className="rounded-xl border border-border bg-surface px-3.5 py-2.5"
              >
                <p className="text-sm font-semibold leading-snug text-foreground">{insight.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{insight.detail}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">{tz}</p>
    </div>
  );
}
