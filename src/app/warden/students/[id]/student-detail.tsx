"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, FilePenLine, Phone, ShieldAlert, UserRound } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { AdvancedGate } from "@/components/shared/redirect";
import { WardenRequestActions } from "@/components/shared/request-actions";
import { ReasonBadge, StatusBadge } from "@/components/shared/status-badge";
import { MovementEventList, StatusTimeline } from "@/components/shared/timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { Alert, Avatar, EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import {
  enrichRequests,
  eventsForRequest,
  requestView,
  studentsDirectory,
  wardenByProfileId,
} from "@/lib/data/queries";
import { CORRECTION_FIELDS } from "@/lib/domain/validation";
import type { CorrectionPatch as CorrectionPatchType } from "@/lib/domain/types";
import { formatSmartDateTime, zonedDateTimeToUtc, zonedParts } from "@/lib/domain/time";

type CorrectionField = (typeof CORRECTION_FIELDS)[number];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function currentCorrectionValue(view: NonNullable<ReturnType<typeof requestView>>, field: CorrectionField, tz: string): string {
  const r = view.request;
  switch (field) {
    case "destination":
      return r.destination;
    case "reasonText":
      return r.reasonText;
    case "notes":
      return r.notes;
    case "expectedReturnAt": {
      const p = zonedParts(r.expectedReturnAt, tz);
      return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
    }
  }
}

export default function StudentDetailClient({ studentId }: { studentId: string }) {
  return (
    <AdvancedGate>
      <StudentDetailContent studentId={studentId} />
    </AdvancedGate>
  );
}

function StudentDetailContent({ studentId }: { studentId: string }) {
  const { db, profile, t, lang, perform } = useApp();
  const now = useNow();
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [correctionFor, setCorrectionFor] = useState<string | null>(null);
  const [field, setField] = useState<CorrectionField>("destination");
  const [newValue, setNewValue] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!db || !profile) return null;
  const warden = wardenByProfileId(db, profile.id);
  const hostelIds = warden?.hostelIds ?? [];
  const allRows = studentsDirectory(db);
  const inScope = allRows.filter((r) => hostelIds.includes(r.student.hostelId));
  const row = allRows.find((r) => r.student.id === studentId) ?? null;
  const tz = db.institution.timezone;

  const backLink = (
    <Button asChild variant="ghost" size="md">
      <Link href="/warden/students" data-testid="student-back">
        <ArrowLeft aria-hidden="true" /> {t("warden.student.back")}
      </Link>
    </Button>
  );

  if (!row) {
    return (
      <div className="space-y-4" data-testid="warden-student-detail">
        {backLink}
        <EmptyState icon={UserRound} title={t("error.NOT_FOUND")} />
      </div>
    );
  }

  if (!inScope.some((r) => r.student.id === studentId)) {
    return (
      <div className="space-y-4" data-testid="warden-student-detail">
        {backLink}
        <Alert tone="danger" title={t("error.FORBIDDEN")} icon={ShieldAlert}>
          {t("warden.students.subtitle")}
        </Alert>
      </div>
    );
  }

  const requests = enrichRequests(
    db,
    db.requests.filter((r) => r.studentId === row.student.id && r.state !== "DRAFT"),
  ).sort((a, b) => b.request.createdAt.localeCompare(a.request.createdAt));

  const selectedView = selectedRequestId ? requestView(db, selectedRequestId) : null;
  const selectedEvents = selectedView ? eventsForRequest(db, selectedView.request.id) : [];
  const correctionView = correctionFor ? requestView(db, correctionFor) : null;
  const corrections = db.corrections
    .filter((c) => c.requestId && requests.some((r) => r.request.id === c.requestId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const openCorrection = (requestId: string) => {
    setCorrectionFor(requestId);
    setField("destination");
    const view = requestView(db, requestId);
    setNewValue(view ? currentCorrectionValue(view, "destination", tz) : "");
    setReason("");
    setError(null);
  };

  const onFieldChange = (next: CorrectionField) => {
    setField(next);
    if (correctionView) setNewValue(currentCorrectionValue(correctionView, next, tz));
    setError(null);
  };

  const submitCorrection = (e: FormEvent) => {
    e.preventDefault();
    if (!correctionView) return;
    setError(null);
    let proposed: CorrectionPatchType;
    if (field === "expectedReturnAt") {
      const [d, tm] = newValue.split("T");
      const utc = d && tm ? zonedDateTimeToUtc(d, tm, tz) : null;
      if (!utc) {
        setError(t("student.new.errorSummary"));
        return;
      }
      proposed = { expectedReturnAt: utc.toISOString() };
    } else if (field === "destination") {
      proposed = { destination: newValue.trim() };
    } else if (field === "reasonText") {
      proposed = { reasonText: newValue.trim() };
    } else {
      proposed = { notes: newValue.trim() };
    }
    if (reason.trim().length < 10) {
      setError(t("student.detail.correctionBody"));
      return;
    }
    const result = perform(
      { type: "correction.request", requestId: correctionView.request.id, reason: reason.trim(), proposedChanges: proposed },
      { success: t("result.correctionRequested"), suppressError: true },
    );
    if (result.ok) {
      setCorrectionFor(null);
    } else {
      setError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    }
  };

  return (
    <div className="space-y-5" data-testid="warden-student-detail">
      <div className="-mb-2">{backLink}</div>
      <PageHeader
        title={row.profile?.fullName ?? t("warden.student.title")}
        description={`${row.student.rollNo} · ${row.hostel?.name ?? "—"}`}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserRound className="size-4 text-brand" aria-hidden="true" />
              {t("warden.student.title")}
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
                <dt className="text-xs text-muted-foreground">{t("common.department")}</dt>
                <dd className="font-medium text-foreground">{row.departmentName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("common.year")}</dt>
                <dd className="font-medium text-foreground">{t("owner.students.yearLabel", { year: row.student.year })}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("common.status")}</dt>
                <dd>
                  <Badge tone={row.student.status === "active" ? "success" : "neutral"}>
                    {row.student.status === "active" ? t("common.active") : t("common.inactive")}
                  </Badge>
                </dd>
              </div>
              {row.profile?.phone ? (
                <div className="col-span-2">
                  <dt className="text-xs text-muted-foreground">{t("common.student")}</dt>
                  <dd className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {row.profile.phone}
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{t("owner.students.guardian")}</CardTitle>
          </CardHeader>
          <CardContent>
            {row.student.guardian ? (
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">{t("common.name")}</dt>
                  <dd className="font-medium text-foreground">{row.student.guardian.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("common.relation")}</dt>
                  <dd className="font-medium text-foreground">{row.student.guardian.relation}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("common.phone")}</dt>
                  <dd className="font-medium text-foreground">{row.student.guardian.phone}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">{t("owner.students.noGuardian")}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="student-history-heading">
        <h2 id="student-history-heading" className="mb-3 text-lg font-semibold text-foreground">
          {t("warden.student.history")}
        </h2>
        {requests.length === 0 ? (
          <EmptyState title={t("warden.student.noHistory")} />
        ) : (
          <TableWrap label={t("warden.student.history")}>
            <Table>
              <THead>
                <TR>
                  <TH>{t("common.destination")}</TH>
                  <TH>{t("common.reason")}</TH>
                  <TH>{t("common.expectedReturn")}</TH>
                  <TH>{t("common.status")}</TH>
                  <TH className="text-right">{t("common.actions")}</TH>
                </TR>
              </THead>
              <TBody>
                {requests.map((v) => (
                  <TR key={v.request.id} data-testid={`student-request-row-${v.request.id}`}>
                    <TD className="font-medium text-foreground">{v.request.destination}</TD>
                    <TD>
                      <ReasonBadge category={v.request.reasonCategory} />
                    </TD>
                    <TD className="whitespace-nowrap">{formatSmartDateTime(v.request.expectedReturnAt, now, tz, lang)}</TD>
                    <TD>
                      <StatusBadge state={v.request.state} short />
                    </TD>
                    <TD className="text-right">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        data-testid={`student-request-open-${v.request.id}`}
                        onClick={() => setSelectedRequestId(v.request.id)}
                      >
                        {t("common.view")}
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </section>

      {corrections.length > 0 ? (
        <section aria-labelledby="corrections-heading">
          <h2 id="corrections-heading" className="mb-2 text-base font-semibold text-foreground">
            {t("student.detail.correctionsTitle")}
          </h2>
          <ul className="space-y-2">
            {corrections.map((c) => (
              <li key={c.id} className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-foreground">
                    {Object.keys(c.proposedChanges)
                      .map((k) => t(`correction.field.${k}` as Parameters<typeof t>[0]))
                      .join(", ")}
                  </span>
                  <Badge tone={c.status === "approved" ? "success" : c.status === "rejected" ? "danger" : "warning"}>
                    {c.status === "approved"
                      ? t("owner.corrections.approvedBadge")
                      : c.status === "rejected"
                        ? t("owner.corrections.rejectedBadge")
                        : t("owner.corrections.pendingBadge")}
                  </Badge>
                </div>
                <p className="mt-1 text-muted-foreground">{c.reason}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Modal
        open={selectedView !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedRequestId(null);
        }}
        title={selectedView ? selectedView.request.destination : ""}
        description={selectedView ? formatSmartDateTime(selectedView.request.expectedReturnAt, now, tz, lang) : undefined}
        size="lg"
        testId="warden-request-detail-dialog"
        closeLabel={t("common.close")}
      >
        {selectedView ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge state={selectedView.request.state} />
              <ReasonBadge category={selectedView.request.reasonCategory} />
              {selectedView.request.isEmergency ? (
                <Badge tone="danger" className="uppercase">
                  {t("warden.goingOut.emergency")}
                </Badge>
              ) : null}
            </div>
            <dl className="grid gap-3 rounded-2xl bg-surface-2/70 p-4 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("common.reason")}</dt>
                <dd className="mt-0.5 text-foreground">{selectedView.request.reasonText}</dd>
              </div>
              {selectedView.request.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("common.notes")}</dt>
                  <dd className="mt-0.5 text-foreground">{selectedView.request.notes}</dd>
                </div>
              ) : null}
            </dl>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-foreground">{t("student.detail.timeline")}</h3>
              <StatusTimeline request={selectedView.request} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-foreground">{t("student.detail.eventsTitle")}</h3>
              <MovementEventList events={selectedEvents} />
            </div>
            <WardenRequestActions view={selectedView} />
            <div className="border-t border-border pt-4">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="request-correction-btn"
                onClick={() => openCorrection(selectedView.request.id)}
              >
                <FilePenLine aria-hidden="true" /> {t("warden.student.requestCorrection")}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={correctionView !== null}
        onOpenChange={(open) => {
          if (!open) setCorrectionFor(null);
        }}
        title={t("student.detail.correctionTitle")}
        description={t("student.detail.correctionBody")}
        size="md"
        testId="warden-correction-dialog"
        closeLabel={t("common.close")}
      >
        <form className="space-y-4" onSubmit={submitCorrection} noValidate>
          <SelectField
            id="warden-correction-field"
            label={t("student.detail.correctionField")}
            value={field}
            onChange={(e) => onFieldChange(e.target.value as CorrectionField)}
            data-testid="warden-correction-field"
          >
            {CORRECTION_FIELDS.map((f) => (
              <option key={f} value={f}>
                {t(`correction.field.${f}`)}
              </option>
            ))}
          </SelectField>
          {field === "expectedReturnAt" ? (
            <TextField
              id="warden-correction-value"
              type="datetime-local"
              label={t("student.detail.correctionNewValue")}
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              data-testid="warden-correction-value"
            />
          ) : (
            <TextAreaField
              id="warden-correction-value"
              label={t("student.detail.correctionNewValue")}
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              data-testid="warden-correction-value"
            />
          )}
          <TextAreaField
            id="warden-correction-reason"
            label={t("student.detail.correctionReason")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            data-testid="warden-correction-reason"
          />
          {error ? (
            <Alert tone="danger" className="py-2 text-sm">
              {error}
            </Alert>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" size="md" onClick={() => setCorrectionFor(null)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="primary" size="md" data-testid="warden-correction-submit">
              {t("student.detail.correctionSubmit")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
