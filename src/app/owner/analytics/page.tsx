"use client";

import { useState } from "react";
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
import { BarChart3, Clock, PieChart as PieIcon, TrendingUp } from "lucide-react";
import { useApp } from "@/components/providers";
import { useIsClient, useNow } from "@/components/hooks";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, SegmentedControl, StatCard } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import {
  getApprovalMetrics,
  getDepartmentComparison,
  getHostelSummaries,
  getLateReturnSummary,
  getOccupancyTrend,
  getReasonDistribution,
  getTrendSeries,
} from "@/lib/domain/analytics";

const COLORS = {
  brand: "#2f54eb",
  success: "#15803d",
  danger: "#b91c1c",
  warning: "#b45309",
  info: "#0e7490",
  violet: "#6d28d9",
};
const PIE_COLORS = [COLORS.brand, COLORS.success, COLORS.warning, COLORS.danger, COLORS.info, COLORS.violet, "#64748b", "#0f766e"];

type RangeValue = "7" | "30" | "90";
type TableKey = "trend" | "occupancy" | "reasons";

export default function OwnerAnalyticsPage() {
  const { db, t } = useApp();
  const now = useNow(60_000);
  const [range, setRange] = useState<RangeValue>("30");
  const [tables, setTables] = useState<Record<TableKey, boolean>>({ trend: false, occupancy: false, reasons: false });
  const mounted = useIsClient();

  if (!db) return null;
  const tz = db.institution.timezone;
  const days = Number(range);
  const from = new Date(now.getTime() - days * 24 * 3600 * 1000);

  const trend = getTrendSeries(db, now, days);
  const occupancy = getOccupancyTrend(db, now, days);
  const reasonDist = getReasonDistribution(db, from, now);
  const hostels = getHostelSummaries(db, now);
  const departments = getDepartmentComparison(db, now, days);
  const approval = getApprovalMetrics(db, from, now);
  const late = getLateReturnSummary(db, from, now);

  const reasonData = reasonDist.map((r) => ({
    name: t(`reason.${r.category}`),
    value: r.count,
    pct: r.pct,
  }));
  const hasReasons = reasonData.some((r) => r.value > 0);

  const toggleTable = (key: TableKey) => setTables((prev) => ({ ...prev, [key]: !prev[key] }));

  const trendSummary = `${trend.reduce((s, p) => s + p.requests, 0)} requests, ${trend.reduce((s, p) => s + p.departures, 0)} departures, ${trend.reduce((s, p) => s + p.returns, 0)} returns across ${days} days.`;
  const occupancySummary = `Occupancy from ${occupancy[0]?.occupancyPct ?? 0}% to ${occupancy[occupancy.length - 1]?.occupancyPct ?? 0}% across ${days} days.`;
  const reasonSummary = reasonData.map((r) => `${r.name}: ${r.value}`).join(", ") || t("owner.analytics.noData");

  return (
    <div className="space-y-5" data-testid="owner-analytics-page">
      <PageHeader
        title={t("owner.analytics.title")}
        description={t("owner.analytics.subtitle")}
        actions={
          <SegmentedControl<RangeValue>
            ariaLabel={t("owner.analytics.range")}
            value={range}
            onChange={setRange}
            options={[
              { value: "7", label: t("owner.analytics.days7"), testId: "analytics-range-7" },
              { value: "30", label: t("owner.analytics.days30"), testId: "analytics-range-30" },
              { value: "90", label: t("owner.analytics.days90"), testId: "analytics-range-90" },
            ]}
          />
        }
      />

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
              <EmptyState icon={PieIcon} title={t("owner.analytics.noData")} />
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

        <Card>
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

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("owner.analytics.deptsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {departments.length === 0 ? (
              <EmptyState title={t("owner.analytics.noData")} />
            ) : (
              <TableWrap label={t("owner.analytics.deptsTitle")}>
                <Table>
                  <THead>
                    <TR>
                      <TH>{t("owner.analytics.dept")}</TH>
                      <TH className="text-right">{t("owner.analytics.students")}</TH>
                      <TH className="text-right">{t("owner.analytics.requestsCol")}</TH>
                      <TH className="text-right">{t("kpi.outside")}</TH>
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
                        <TD className="tabular text-right">{d.outside}</TD>
                        <TD className="tabular text-right">{d.overdue}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">{tz}</p>
    </div>
  );
}
