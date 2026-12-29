"use client";

import { useState } from "react";
import { Download, FileDown, FileText, Printer } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { RangeFilter, useRangeState } from "@/components/shared/range-filter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField } from "@/components/ui/form";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import {
  REPORT_KINDS,
  buildGenericReport,
  genericReportToCsv,
  genericReportToPdf,
  type ReportKind,
  type ReportPeriod,
} from "@/lib/domain/reports";
import { formatDateTime } from "@/lib/domain/time";
import { downloadPdfFile, downloadTextFile } from "@/lib/utils";
import { hasTranslationKey } from "@/i18n";

const PERIOD_KINDS: { value: ReportPeriod; testId: string; labelKey: "owner.reports.daily" | "owner.reports.weekly" | "owner.reports.monthly" }[] = [
  { value: "daily", testId: "report-period-daily", labelKey: "owner.reports.daily" },
  { value: "weekly", testId: "report-period-weekly", labelKey: "owner.reports.weekly" },
  { value: "monthly", testId: "report-period-monthly", labelKey: "owner.reports.monthly" },
];

export default function OwnerReportsPage() {
  const { db, t, lang } = useApp();
  const now = useNow(60_000);
  const [kind, setKind] = useState<ReportKind>("daily");
  const [hostelId, setHostelId] = useState<string>("all");
  const rangeState = useRangeState(now, db?.institution.timezone ?? "Asia/Kolkata", "today");

  if (!db) return null;
  const tz = db.institution.timezone;
  const { range } = rangeState;

  const report = buildGenericReport(db, {
    kind,
    range,
    hostelIds: hostelId === "all" ? undefined : [hostelId],
    now,
    t,
    lang,
  });

  const stamp = report.generatedAt.slice(0, 10);
  const exportCsv = () => {
    downloadTextFile(`hostelos-${kind}-report-${stamp}.csv`, genericReportToCsv(report));
  };
  const exportPdf = () => {
    downloadPdfFile(`hostelos-${kind}-report-${stamp}.pdf`, genericReportToPdf(report));
  };

  const pickPeriod = (period: ReportPeriod) => {
    setKind(period);
    rangeState.onPresetChange(period === "daily" ? "today" : period === "weekly" ? "last7" : "current_month");
  };

  const totalsEntries = Object.entries(report.totals);
  const alignedTotals =
    totalsEntries.length > 0 && Object.keys(report.totals).every((k) => report.columns.some((c) => c.key === k));
  const totalLabel = (key: string) => {
    const column = report.columns.find((c) => c.key === key);
    if (column) return column.label;
    const totalKey = `report.total.${key}`;
    return hasTranslationKey(totalKey) ? t(totalKey) : key;
  };

  return (
    <div className="space-y-5" data-testid="owner-reports-page">
      <div className="print-only mb-4">
        <h1 className="text-xl font-bold">HOSTELOS — {t("owner.reports.reportTitle")}</h1>
        <p className="text-sm">
          {db.institution.name} · {report.rangeLabel}
        </p>
      </div>

      <PageHeader
        title={t("owner.reports.title")}
        description={t("owner.reports.subtitle")}
        actions={
          <>
            <Button type="button" variant="secondary" size="md" data-testid="report-export-csv" onClick={exportCsv}>
              <Download aria-hidden="true" /> {t("owner.reports.exportCsv")}
            </Button>
            <Button type="button" variant="secondary" size="md" data-testid="report-export-pdf" onClick={exportPdf}>
              <FileDown aria-hidden="true" /> {t("owner.reports.exportPdf")}
            </Button>
            <Button type="button" variant="secondary" size="md" data-testid="report-print" onClick={() => window.print()}>
              <Printer aria-hidden="true" /> {t("owner.reports.print")}
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <SelectField
              id="report-kind"
              label={t("owner.reports.kind")}
              value={kind}
              onChange={(e) => setKind(e.target.value as ReportKind)}
              data-testid="report-kind"
            >
              {REPORT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`owner.reports.kind.${k}`)}
                </option>
              ))}
            </SelectField>

            <SelectField
              id="report-hostel"
              label={t("owner.reports.hostelFilter")}
              value={hostelId}
              onChange={(e) => setHostelId(e.target.value)}
              data-testid="report-hostel-filter"
            >
              <option value="all">{t("owner.reports.allHostels")}</option>
              {db.hostels.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </SelectField>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{t("owner.reports.period")}</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("owner.reports.period")}>
                {PERIOD_KINDS.map((p) => {
                  const active = kind === p.value;
                  return (
                    <button
                      key={p.value}
                      type="button"
                      data-testid={p.testId}
                      aria-pressed={active}
                      onClick={() => pickPeriod(p.value)}
                      className={
                        "focus-ring min-h-10 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold transition-colors " +
                        (active
                          ? "border-brand bg-brand-50 text-brand-600"
                          : "border-border bg-surface text-foreground hover:bg-surface-2")
                      }
                    >
                      {t(p.labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-foreground" data-testid="report-title">
            {t(`owner.reports.kind.${kind}`)} · {report.title}
          </h2>
          <p className="text-sm text-muted-foreground">
            {db.institution.name} · {report.rangeLabel} · {t("owner.reports.rows")}: {report.rows.length}
          </p>
        </div>
        <p className="text-sm text-muted-foreground" data-testid="report-generated-at">
          {t("owner.reports.generatedAt", { time: formatDateTime(report.generatedAt, tz, lang) })} · {report.rangeLabel}
        </p>
      </div>

      {report.rows.length === 0 ? (
        <EmptyState icon={FileText} title={t("owner.reports.noRows")} />
      ) : (
        <TableWrap label={report.title}>
          <Table data-testid="report-table">
            <THead>
              <TR>
                {report.columns.map((c) => (
                  <TH key={c.key} className={c.key === report.columns[0].key ? undefined : "text-right"}>
                    {c.label}
                  </TH>
                ))}
              </TR>
            </THead>
            <TBody>
              {report.rows.map((row, i) => (
                <TR key={i} data-testid={`report-row-${i}`}>
                  {report.columns.map((c, ci) => {
                    const value = row[c.key];
                    return (
                      <TD
                        key={c.key}
                        className={
                          ci === 0
                            ? "font-medium text-foreground"
                            : "tabular text-right"
                        }
                      >
                        {value === null || value === undefined || value === "" ? "—" : String(value)}
                      </TD>
                    );
                  })}
                </TR>
              ))}
              <TR className="bg-surface-2/70 font-semibold" data-testid="report-totals-row">
                {alignedTotals ? (
                  report.columns.map((c, ci) => {
                    if (ci === 0) return <TD key={c.key}>{t("owner.reports.totals")}</TD>;
                    const value = report.totals[c.key];
                    return (
                      <TD key={c.key} className="tabular text-right">
                        {value === undefined ? "—" : String(value)}
                      </TD>
                    );
                  })
                ) : (
                  <>
                    <TD>{t("owner.reports.totals")}</TD>
                    <TD colSpan={Math.max(1, report.columns.length - 1)} className="text-right">
                      {totalsEntries.map(([k, v]) => `${totalLabel(k)}: ${v}`).join(" · ")}
                    </TD>
                  </>
                )}
              </TR>
            </TBody>
          </Table>
        </TableWrap>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card data-testid="report-distribution-card">
          <CardHeader>
            <CardTitle className="text-base">{t("owner.reports.distribution")}</CardTitle>
          </CardHeader>
          <CardContent>
            {report.categoryDistribution.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("owner.reports.noRows")}</p>
            ) : (
              <TableWrap label={t("owner.reports.distribution")}>
                <Table data-testid="report-distribution">
                  <THead>
                    <TR>
                      <TH>{t("common.reason")}</TH>
                      <TH className="text-right">{t("owner.reports.rows")}</TH>
                      <TH className="text-right">{t("owner.analytics.share")}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {report.categoryDistribution.map((d) => (
                      <TR key={d.category}>
                        <TD>{d.category}</TD>
                        <TD className="tabular text-right">{d.count}</TD>
                        <TD className="tabular text-right">{d.pct}%</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("owner.reports.observations")}</CardTitle>
          </CardHeader>
          <CardContent>
            {report.observations.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("owner.overview.noData")}</p>
            ) : (
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground" data-testid="report-insights">
                {report.observations.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
