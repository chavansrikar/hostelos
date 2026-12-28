"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { useApp } from "@/components/providers";
import { useWindowParam } from "@/components/hooks";
import { AdvancedGate } from "@/components/shared/redirect";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { studentsOfHostels, wardenByProfileId } from "@/lib/data/queries";
import type { ExitRequestState } from "@/lib/domain/workflow";

export default function WardenStudentsPage() {
  return (
    <AdvancedGate>
      <WardenStudentsContent />
    </AdvancedGate>
  );
}

function WardenStudentsContent() {
  const { db, profile, t } = useApp();
  const initialQuery = useWindowParam("q");
  const [queryDraft, setQueryDraft] = useState<string | null>(null);
  if (!db || !profile) return null;
  const query = queryDraft ?? initialQuery;
  const setQuery = setQueryDraft;
  const warden = wardenByProfileId(db, profile.id);
  const hostelIds = warden?.hostelIds ?? [];
  const rows = studentsOfHostels(db, hostelIds);
  const q = query.trim().toLowerCase();
  const filtered = rows.filter((row) => {
    if (!q) return true;
    const hay = `${row.profile?.fullName ?? ""} ${row.student.rollNo} ${row.room?.number ?? ""} ${row.profile?.email ?? ""} ${row.departmentName}`.toLowerCase();
    return hay.includes(q);
  });

  return (
    <div className="space-y-4" data-testid="warden-students-page">
      <PageHeader title={t("warden.students.title")} description={t("warden.students.subtitle")} />
      <div className="relative w-full sm:max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("warden.students.search")}
          aria-label={t("warden.students.search")}
          data-testid="students-search"
          className="pl-9"
        />
      </div>
      {hostelIds.length === 0 ? (
        <EmptyState title={t("warden.overview.noHostels")} />
      ) : filtered.length === 0 ? (
        <EmptyState title={t("warden.students.empty")} />
      ) : (
        <TableWrap label={t("warden.students.title")}>
          <Table>
            <THead>
              <TR>
                <TH>{t("common.student")}</TH>
                <TH>{t("common.rollNo")}</TH>
                <TH>{t("common.room")}</TH>
                <TH>{t("common.department")}</TH>
                <TH>{t("common.status")}</TH>
                <TH className="text-right">{t("common.actions")}</TH>
              </TR>
            </THead>
            <TBody>
              {filtered.map((row) => (
                <TR key={row.student.id} data-testid={`student-row-${row.student.id}`}>
                  <TD>
                    <p className="font-semibold text-foreground">{row.profile?.fullName ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">{row.hostel?.name ?? "—"}</p>
                  </TD>
                  <TD className="whitespace-nowrap">{row.student.rollNo}</TD>
                  <TD className="whitespace-nowrap">{row.room?.number ?? t("common.unassigned")}</TD>
                  <TD>
                    {row.departmentName} · {t("owner.students.yearLabel", { year: row.student.year })}
                  </TD>
                  <TD>
                    {row.currentState ? (
                      <StatusBadge state={row.currentState as ExitRequestState} short />
                    ) : (
                      <span className="text-xs text-muted-foreground">{t("student.status.inside")}</span>
                    )}
                  </TD>
                  <TD className="text-right">
                    <Button asChild variant="secondary" size="sm">
                      <Link href={`/warden/students/${row.student.id}`} data-testid={`student-open-${row.student.id}`}>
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
    </div>
  );
}
