"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BedDouble, Phone, ShieldAlert, UserRound } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { ReasonBadge, StatusBadge } from "@/components/shared/status-badge";
import { MovementEventList, StatusTimeline } from "@/components/shared/timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField } from "@/components/ui/form";
import { Avatar, EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { enrichRequests, eventsForRequest, studentsDirectory } from "@/lib/data/queries";
import { formatSmartDateTime } from "@/lib/domain/time";

export default function StudentDetailClient({ studentId }: { studentId: string }) {
  const { db, t, lang, perform } = useApp();
  const now = useNow();
  const [roomDraft, setRoomDraft] = useState<string | null>(null);

  const row = db ? studentsDirectory(db).find((r) => r.student.id === studentId) ?? null : null;

  if (!db) return null;
  const tz = db.institution.timezone;
  const back = (
    <Button asChild variant="ghost" size="md">
      <Link href="/owner/students" data-testid="owner-student-back">
        <ArrowLeft aria-hidden="true" /> {t("owner.students.back")}
      </Link>
    </Button>
  );

  if (!row) {
    return (
      <div className="space-y-4" data-testid="owner-student-detail">
        <div className="-mb-2">{back}</div>
        <EmptyState icon={UserRound} title={t("error.NOT_FOUND")} />
      </div>
    );
  }

  const st = row.student;
  const roomId = roomDraft ?? st.roomId ?? "";
  const setRoomId = setRoomDraft;
  const rooms = db.rooms.filter((r) => r.hostelId === st.hostelId);
  const requests = enrichRequests(
    db,
    db.requests.filter((r) => r.studentId === st.id && r.state !== "DRAFT"),
  ).sort((a, b) => b.request.createdAt.localeCompare(a.request.createdAt));
  const active = requests.find((v) => !["RETURNED", "REJECTED", "CANCELLED"].includes(v.request.state)) ?? null;
  const activeEvents = active ? eventsForRequest(db, active.request.id) : [];
  const isDirty = (st.roomId ?? "") !== roomId;

  const saveRoom = () => {
    const res = perform(
      { type: "admin.assignRoom", studentId: st.id, roomId: roomId || null },
      { success: t("owner.students.roomUpdated"), suppressError: true },
    );
    if (res.ok) setRoomDraft(null);
  };

  return (
    <div className="space-y-5" data-testid="owner-student-detail">
      <div className="-mb-2">{back}</div>
      <PageHeader
        title={row.profile?.fullName ?? t("owner.students.detail")}
        description={`${st.rollNo} · ${row.hostel?.name ?? "—"} · ${row.departmentName}`}
        actions={
          <Badge tone={st.status === "active" ? "success" : "neutral"} size="md">
            {st.status === "active" ? t("common.active") : t("common.inactive")}
          </Badge>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserRound className="size-4 text-brand" aria-hidden="true" />
              {t("owner.students.profileTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <Avatar name={row.profile?.fullName} src={row.profile?.avatarUrl} size="lg" />
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{row.profile?.fullName}</p>
                <p className="truncate text-xs text-muted-foreground">{row.profile?.email}</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">{t("common.room")}</dt>
                <dd className="font-medium text-foreground">{row.room?.number ?? t("common.unassigned")}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("common.year")}</dt>
                <dd className="font-medium text-foreground">{t("owner.students.yearLabel", { year: st.year })}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("common.department")}</dt>
                <dd className="font-medium text-foreground">{row.departmentName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("common.hostel")}</dt>
                <dd className="font-medium text-foreground">{row.hostel?.name ?? "—"}</dd>
              </div>
              {row.profile?.phone ? (
                <div className="col-span-2">
                  <dt className="text-xs text-muted-foreground">{t("common.phone")}</dt>
                  <dd className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {row.profile.phone}
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("owner.students.guardian")}</CardTitle>
          </CardHeader>
          <CardContent>
            {st.guardian ? (
              <dl className="space-y-2.5 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">{t("common.name")}</dt>
                  <dd className="font-medium text-foreground">{st.guardian.name}</dd>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("common.relation")}</dt>
                    <dd className="font-medium text-foreground">{st.guardian.relation}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("common.phone")}</dt>
                    <dd className="font-medium text-foreground">{st.guardian.phone}</dd>
                  </div>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">{t("owner.students.noGuardian")}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BedDouble className="size-4 text-brand" aria-hidden="true" />
              {t("owner.students.roomAssign")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <SelectField
              id="student-room-select"
              label={t("common.room")}
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              data-testid="student-room-select"
            >
              <option value="">{t("owner.students.noRoom")}</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.number} ({t("owner.hostels.capacity")} {r.capacity})
                </option>
              ))}
            </SelectField>
            <Button
              type="button"
              variant="primary"
              size="md"
              className="w-full"
              data-testid="student-room-save"
              disabled={!isDirty}
              onClick={saveRoom}
            >
              {t("common.save")}
            </Button>
            <p className="text-xs text-muted-foreground">{t("owner.students.roomUpdated")}</p>
          </CardContent>
        </Card>
      </div>

      {active ? (
        <Card className="border-brand/30">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">{t("owner.students.activeRequest")}</CardTitle>
            <StatusBadge state={active.request.state} />
          </CardHeader>
          <CardContent className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">{t("common.destination")}</dt>
                  <dd className="font-medium text-foreground">{active.request.destination}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("common.expectedReturn")}</dt>
                  <dd className="font-medium text-foreground">
                    {formatSmartDateTime(active.request.expectedReturnAt, now, tz, lang)}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">{t("common.reason")}</dt>
                  <dd className="mt-0.5 flex flex-wrap items-center gap-2 text-foreground">
                    <ReasonBadge category={active.request.reasonCategory} />
                    {active.request.reasonText}
                  </dd>
                </div>
              </dl>
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("student.detail.timeline")}
                </h3>
                <StatusTimeline request={active.request} />
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("student.detail.eventsTitle")}
              </h3>
              <MovementEventList events={activeEvents} />
            </div>
          </CardContent>
        </Card>
      ) : null}

      <section aria-labelledby="owner-student-movement">
        <h2 id="owner-student-movement" className="mb-3 text-lg font-semibold text-foreground">
          {t("owner.students.movement")}
        </h2>
        {requests.length === 0 ? (
          <EmptyState icon={ShieldAlert} title={t("owner.students.noRequests")} />
        ) : (
          <TableWrap label={t("owner.students.movement")}>
            <Table>
              <THead>
                <TR>
                  <TH>{t("common.destination")}</TH>
                  <TH>{t("common.reason")}</TH>
                  <TH>{t("common.expectedReturn")}</TH>
                  <TH>{t("common.status")}</TH>
                </TR>
              </THead>
              <TBody>
                {requests.map((v) => (
                  <TR key={v.request.id} data-testid={`owner-student-request-row-${v.request.id}`}>
                    <TD className="font-medium text-foreground">
                      {v.request.correctedFields.destination ?? v.request.destination}
                    </TD>
                    <TD>
                      <ReasonBadge category={v.request.reasonCategory} />
                    </TD>
                    <TD className="whitespace-nowrap">
                      {formatSmartDateTime(v.request.expectedReturnAt, now, tz, lang)}
                    </TD>
                    <TD>
                      <StatusBadge state={v.request.state} short />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </section>

    </div>
  );
}
