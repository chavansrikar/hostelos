"use client";

import { Download, FileText, Printer } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { AdvancedGate } from "@/components/shared/redirect";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { wardenByProfileId } from "@/lib/data/queries";
import { toCsv } from "@/lib/domain/csv";
import { buildReport, reportToCsvColumns } from "@/lib/domain/reports";
import { formatDateTime } from "@/lib/domain/time";
import { downloadTextFile } from "@/lib/utils";

export default function WardenReportsPage() {
  return (
    <AdvancedGate>
      <WardenReportsContent />
    </AdvancedGate>
  );
}

function WardenReportsContent() {
  const { db, profile, t, lang } = useApp();
  const now = useNow(60_000);
  if (!db || !profile) return null;
  const warden = wardenByProfileId(db, profile.id);
  const hostelIds = warden?.hostelIds ?? [];
  const report = buildReport(db, "daily", now, hostelIds, t, lang);
  const tz = db.institution.timezone;

  const exportCsv = () => {
    const columns = reportToCsvColumns(t).map((c) => ({ key: c.key as string, label: c.label }));
    const rows = report.rows.map((r) => ({ ...r }) as unknown as Record<string, unknown>);
    const csv = toCsv(columns, rows);
    downloadTextFile(`hostelos-daily-report-${report.generatedAt.slice(0, 10)}.csv`, csv);
  };

  return (
    <div className="space-y-5" data-testid="warden-reports-page">
      <div className="print-only mb-4">
        <h1 className="text-xl font-bold">HOSTELOS — {t("warden.reports.title")}</h1>
        <p className="text-sm">{report.rangeLabel}</p>
      </div>
      <PageHeader
        title={t("warden.reports.title")}
        description={t("warden.reports.subtitle")}
        actions={
          <>
            <Button type="button" variant="secondary" size="md" data-testid="report-export-csv" onClick={exportCsv}>
              <Download aria-hidden="true" /> {t("owner.reports.exportCsv")}
            </Button>
            <Button type="button" variant="secondary" size="md" data-testid="report-print" onClick={() => window.print()}>
              <Printer aria-hidden="true" /> {t("owner.reports.print")}
            </Button>
          </>
        }
      />
      <p className="text-sm text-muted-foreground" data-testid="report-generated-at">
        {t("owner.reports.generatedAt", { time: formatDateTime(report.generatedAt, tz, lang) })} · {report.rangeLabel}
      </p>

      {hostelIds.length === 0 ? (
        <EmptyState icon={FileText} title={t("warden.overview.noHostels")} />
      ) : (
        <>
          <TableWrap label={t("warden.reports.title")}>
            <Table>
              <THead>
                <TR>
                  <TH>{t("report.hostel")}</TH>
                  <TH className="text-right">{t("report.students")}</TH>
                  <TH className="text-right">{t("report.requests")}</TH>
                  <TH className="text-right">{t("report.approved")}</TH>
                  <TH className="text-right">{t("report.rejected")}</TH>
                  <TH className="text-right">{t("report.departures")}</TH>
                  <TH className="text-right">{t("report.returns")}</TH>
                  <TH className="text-right">{t("report.overdueFlags")}</TH>
                  <TH className="text-right">{t("report.avgApproval")}</TH>
                </TR>
              </THead>
              <TBody>
                {report.rows.map((r) => (
                  <TR key={r.hostelId} data-testid={`report-row-${r.hostelId}`}>
                    <TD>
                      <p className="font-semibold text-foreground">{r.hostel}</p>
                      <p className="text-xs text-muted-foreground">{r.code}</p>
                    </TD>
                    <TD className="tabular text-right">{r.students}</TD>
                    <TD className="tabular text-right">{r.requests}</TD>
                    <TD className="tabular text-right">{r.approved}</TD>
                    <TD className="tabular text-right">{r.rejected}</TD>
                    <TD className="tabular text-right">{r.departures}</TD>
                    <TD className="tabular text-right">{r.returns}</TD>
                    <TD className="tabular text-right">{r.overdueFlags}</TD>
                    <TD className="tabular text-right">{r.avgApprovalMinutes}</TD>
                  </TR>
                ))}
                <TR className="bg-surface-2/70 font-semibold">
                  <TD>{t("owner.reports.totals")}</TD>
                  <TD className="tabular text-right">{report.totals.students}</TD>
                  <TD className="tabular text-right">{report.totals.requests}</TD>
                  <TD className="tabular text-right">{report.totals.approved}</TD>
                  <TD className="tabular text-right">{report.totals.rejected}</TD>
                  <TD className="tabular text-right">{report.totals.departures}</TD>
                  <TD className="tabular text-right">{report.totals.returns}</TD>
                  <TD className="tabular text-right">{report.totals.overdueFlags}</TD>
                  <TD className="tabular text-right">{report.totals.avgApprovalMinutes}</TD>
                </TR>
              </TBody>
            </Table>
          </TableWrap>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("owner.reports.insights")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground">
                {report.insights.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
