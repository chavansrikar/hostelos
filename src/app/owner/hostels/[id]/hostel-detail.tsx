"use client";

import Link from "next/link";
import { ArrowLeft, BedDouble, Building2, DoorOpen, ShieldCheck, Users } from "lucide-react";
import { useApp } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { getHostelSummaries } from "@/lib/domain/analytics";
import { hostelDetail } from "@/lib/data/queries";
import { useNow } from "@/components/hooks";

export default function HostelDetailClient({ hostelId }: { hostelId: string }) {
  const { db, t } = useApp();
  const now = useNow(60_000);
  if (!db) return null;
  const detail = hostelDetail(db, hostelId);
  const back = (
    <Button asChild variant="ghost" size="md">
      <Link href="/owner/hostels" data-testid="hostel-detail-back">
        <ArrowLeft aria-hidden="true" /> {t("owner.hostels.title")}
      </Link>
    </Button>
  );

  if (!detail) {
    return (
      <div className="space-y-4" data-testid="owner-hostel-detail">
        <div className="-mb-2">{back}</div>
        <EmptyState icon={Building2} title={t("error.NOT_FOUND")} />
      </div>
    );
  }

  const h = detail.hostel;
  const campus = db.campuses.find((c) => c.id === h.campusId);
  const summary = getHostelSummaries(db, now).find((s) => s.hostelId === h.id);
  const occRooms = new Set(
    db.students.filter((s) => s.status === "active" && s.hostelId === h.id && s.roomId).map((s) => s.roomId),
  ).size;

  return (
    <div className="space-y-5" data-testid="owner-hostel-detail">
      <div className="-mb-2">{back}</div>
      <PageHeader
        title={h.name}
        description={`${h.code} · ${campus?.name ?? "—"}${h.address ? ` · ${h.address}` : ""}`}
        actions={
          <Badge tone={h.status === "active" ? "success" : "neutral"} size="md">
            {h.status === "active" ? t("owner.hostels.active") : t("owner.hostels.archived")}
          </Badge>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label={t("common.students")} value={`${detail.students}/${h.capacity}`} icon={Users} testId="hostel-detail-students" />
        <StatCard label={t("kpi.outside")} value={detail.outside} tone="info" icon={DoorOpen} testId="hostel-detail-outside" />
        <StatCard label={t("kpi.pending")} value={detail.pending} tone="warning" icon={BedDouble} testId="hostel-detail-pending" />
        <StatCard label={t("kpi.overdue")} value={detail.overdue} tone="danger" icon={DoorOpen} testId="hostel-detail-overdue" />
        <StatCard
          label={t("kpi.occupancy")}
          value={`${summary?.occupancyPct ?? 0}%`}
          hint={`${occRooms}/${summary?.rooms ?? 0} ${t("kpi.rooms")}`}
          icon={Building2}
          testId="hostel-detail-occupancy"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
            {t("owner.hostels.wardens")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {detail.wardens.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("owner.hostels.noWardens")}</p>
          ) : (
            <ul className="flex flex-wrap gap-2" data-testid="hostel-detail-wardens">
              {detail.wardens.map((w) => (
                <li
                  key={w.warden.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2/60 px-3 py-1.5 text-sm"
                >
                  <span className="font-semibold text-foreground">{w.name}</span>
                  <span className="text-xs text-muted-foreground">{w.warden.employeeId}</span>
                  <Badge tone={w.warden.status === "active" ? "success" : "neutral"}>
                    {w.warden.status === "active" ? t("common.active") : t("common.inactive")}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="hostel-buildings-heading">
        <h2 id="hostel-buildings-heading" className="mb-3 text-lg font-semibold text-foreground">
          {t("owner.hostels.buildings")}
        </h2>
        {detail.buildings.length === 0 ? (
          <EmptyState icon={Building2} title={t("owner.hostels.noRooms")} />
        ) : (
          <div className="space-y-4">
            {detail.buildings.map((b) => (
              <Card key={b.id}>
                <CardHeader>
                  <CardTitle className="text-base">{b.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {b.floors.map((f) => (
                    <div key={f.id}>
                      <h3 className="mb-2 text-sm font-semibold text-foreground">{f.name}</h3>
                      {f.rooms.length === 0 ? (
                        <p className="text-xs text-muted-foreground">{t("owner.hostels.noRooms")}</p>
                      ) : (
                        <TableWrap label={`${b.name} — ${f.name}`}>
                          <Table>
                            <THead>
                              <TR>
                                <TH>{t("common.room")}</TH>
                                <TH>{t("common.status")}</TH>
                                <TH className="text-right">{t("common.students")}</TH>
                                <TH className="text-right">{t("owner.hostels.capacity")}</TH>
                              </TR>
                            </THead>
                            <TBody>
                              {f.rooms.map((r) => (
                                <TR key={r.id} data-testid={`hostel-room-row-${r.id}`}>
                                  <TD className="font-semibold text-foreground">{r.number}</TD>
                                  <TD>
                                    <Badge tone={r.occupied >= r.capacity ? "warning" : "neutral"}>
                                      {r.occupied}/{r.capacity}
                                    </Badge>
                                  </TD>
                                  <TD className="tabular text-right">{r.occupied}</TD>
                                  <TD className="tabular text-right">{r.capacity}</TD>
                                </TR>
                              ))}
                            </TBody>
                          </Table>
                        </TableWrap>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
