"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  Camera,
  FilePenLine,
  MapPin,
  MessageSquareText,
  ShieldAlert,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { ConfirmSheet } from "@/components/shared/confirm-sheet";
import { GroupMembers } from "@/components/shared/group-members";
import { ReturnEvidenceCard } from "@/components/shared/return-evidence";
import { StudentReturnPanel } from "@/components/shared/return-panel";
import { StatusBadge, ReasonBadge } from "@/components/shared/status-badge";
import { MovementEventList, StatusTimeline } from "@/components/shared/timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { Alert, EmptyState } from "@/components/ui/misc";
import { eventsForRequest, requestView, studentByProfileId } from "@/lib/data/queries";
import { requestHasStudent } from "@/lib/domain/group";
import type { CorrectionPatch } from "@/lib/domain/types";
import { CORRECTION_FIELDS } from "@/lib/domain/validation";
import { formatDateTime, formatSmartDateTime, zonedDateTimeToUtc, zonedParts } from "@/lib/domain/time";

type CorrectionField = (typeof CORRECTION_FIELDS)[number];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function initialCorrectionValue(
  field: CorrectionField,
  values: { destination: string; reasonText: string; notes: string; expectedReturnAt: string },
  tz: string,
): string {
  switch (field) {
    case "destination":
      return values.destination;
    case "reasonText":
      return values.reasonText;
    case "notes":
      return values.notes;
    case "expectedReturnAt": {
      const p = zonedParts(values.expectedReturnAt, tz);
      return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
    }
  }
}

export default function RequestDetailClient({ requestId }: { requestId: string }) {
  const { db, profile, t, lang, perform } = useApp();
  const now = useNow();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [field, setField] = useState<CorrectionField>("destination");
  const [newValue, setNewValue] = useState("");
  const [reason, setReason] = useState("");
  const [correctionError, setCorrectionError] = useState<string | null>(null);

  if (!db || !profile) return null;
  const student = studentByProfileId(db, profile.id);
  const view = requestView(db, requestId);
  const tz = db.institution.timezone;

  if (!view || !student || !requestHasStudent(view.request, student.id)) {
    return (
      <div className="space-y-4" data-testid="student-request-detail">
        <Button asChild variant="ghost" size="md">
          <Link href="/student/history">
            <ArrowLeft aria-hidden="true" /> {t("student.history.title")}
          </Link>
        </Button>
        <EmptyState icon={ShieldAlert} title={t("error.FORBIDDEN")} description={t("error.NOT_FOUND")} />
      </div>
    );
  }

  const r = view.request;
  const isLead = r.studentId === student.id;
  const isGroup = view.participants.length > 1;
  const events = eventsForRequest(db, r.id);
  const corrections = db.corrections
    .filter((c) => c.requestId === r.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const effective = {
    destination: r.correctedFields.destination ?? r.destination,
    reasonText: r.correctedFields.reasonText ?? r.reasonText,
    notes: r.correctedFields.notes ?? r.notes,
    expectedReturnAt: r.correctedFields.expectedReturnAt ?? r.expectedReturnAt,
  };
  const isCorrected = (key: keyof CorrectionPatch) => r.correctedFields[key] !== undefined;
  const correctedBadge = (
    <Badge tone="violet" className="ml-1.5 align-middle">
      {t("student.detail.correctionNote")}
    </Badge>
  );

  const canCancel = isLead && ["DRAFT", "PENDING", "NEEDS_CLARIFICATION", "APPROVED"].includes(r.state);
  const canConfirmReturn = isLead && (r.state === "EXIT_VERIFIED" || r.state === "OVERDUE");
  const canEditResubmit = isLead && (r.state === "DRAFT" || r.state === "NEEDS_CLARIFICATION");
  const editHref = r.state === "DRAFT" ? `/student/new?edit=${r.id}` : `/student/new?resubmit=${r.id}`;
  const canCorrect = isLead && !["DRAFT", "CANCELLED"].includes(r.state);

  const openCorrection = () => {
    setField("destination");
    setNewValue(initialCorrectionValue("destination", effective, tz));
    setReason("");
    setCorrectionError(null);
    setCorrectionOpen(true);
  };

  const onFieldChange = (next: CorrectionField) => {
    setField(next);
    setNewValue(initialCorrectionValue(next, effective, tz));
    setCorrectionError(null);
  };

  const submitCorrection = (e: FormEvent) => {
    e.preventDefault();
    setCorrectionError(null);
    let proposed: CorrectionPatch;
    if (field === "expectedReturnAt") {
      const [d, tm] = newValue.split("T");
      const utc = d && tm ? zonedDateTimeToUtc(d, tm, tz) : null;
      if (!utc) {
        setCorrectionError(t("error.VALIDATION"));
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
      setCorrectionError(t("error.VALIDATION"));
      return;
    }
    const result = perform(
      { type: "correction.request", requestId: r.id, reason: reason.trim(), proposedChanges: proposed },
      { success: t("student.detail.correctionSent"), suppressError: true },
    );
    if (result.ok) {
      setCorrectionOpen(false);
    } else {
      setCorrectionError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    }
  };

  return (
    <div className="space-y-4" data-testid="student-request-detail">
      <div className="flex items-center justify-between gap-2">
        <Button asChild variant="ghost" size="md" className="-ml-2">
          <Link href="/student/history" data-testid="detail-back">
            <ArrowLeft aria-hidden="true" /> {t("common.back")}
          </Link>
        </Button>
        <StatusBadge state={r.state} testId={`detail-status-${r.state}`} />
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("student.detail.title")}
        </p>
        <h1 className="mt-0.5 text-2xl font-bold leading-tight tracking-tight text-foreground">
          {effective.destination}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <ReasonBadge category={r.reasonCategory} />
          {r.academicSubcategory ? (
            <Badge tone="info" data-testid="detail-subcategory">
              {t(`subcategory.${r.academicSubcategory}` as Parameters<typeof t>[0])}
            </Badge>
          ) : null}
          {r.isEmergency ? (
            <Badge tone="danger" className="uppercase" data-testid="detail-emergency">
              <TriangleAlert className="size-3" aria-hidden="true" /> {t("student.detail.emergency")}
            </Badge>
          ) : null}
        </div>
      </div>

      {!isLead ? (
        <Alert tone="info" data-testid="companion-notice">
          {t("group.companionNotice")}
        </Alert>
      ) : null}
      {isLead && isGroup ? (
        <Alert tone="info" data-testid="lead-group-hint">
          {t("group.leadHint")}
        </Alert>
      ) : null}
      <GroupMembers
        participants={view.participants}
        leadStudentId={r.studentId}
        currentStudentId={student.id}
      />

      {r.state === "NEEDS_CLARIFICATION" && r.clarificationNote ? (
        <Alert tone="warning" title={t("student.new.clarificationNote")} icon={MessageSquareText} data-testid="detail-clarification-note">
          {r.clarificationNote}
        </Alert>
      ) : null}
      {r.state === "REJECTED" && r.decisionNote ? (
        <Alert tone="danger" title={t("student.detail.rejected")} data-testid="detail-rejection-note">
          {r.decisionNote}
        </Alert>
      ) : null}
      {r.state === "APPROVED" ? (
        <Alert tone="info" title={t("student.detail.wentOutTitle")}>
          {t("student.detail.wentOutBody")}
        </Alert>
      ) : null}
      {r.state === "DRAFT" ? (
        <Alert tone="info">{t("student.detail.draftHint")}</Alert>
      ) : null}
      {r.state === "RETURN_PENDING" ? (
        <Alert tone="warning">{t("student.home.returnPending")}</Alert>
      ) : null}
      {r.state === "CANCELLED" ? (
        <Alert tone="info" title={t("student.detail.cancelled")}>
          {r.cancelReason || t("result.cancelled")}
        </Alert>
      ) : null}

      {canConfirmReturn ? <StudentReturnPanel view={view} /> : null}

      {canEditResubmit || canCancel ? (
        <div className="flex flex-col gap-2">
          {canEditResubmit ? (
            <Button asChild variant="primary" size="lg" className="w-full">
              <Link href={editHref} data-testid="student-detail-edit">
                <FilePenLine aria-hidden="true" />
                {r.state === "DRAFT" ? t("common.edit") : t("student.detail.editResubmit")}
              </Link>
            </Button>
          ) : null}
          {canCancel ? (
            <Button
              type="button"
              variant="ghostDanger"
              size="lg"
              className="w-full"
              data-testid="student-detail-cancel"
              onClick={() => {
                setCancelReason("");
                setCancelOpen(true);
              }}
            >
              <XCircle aria-hidden="true" /> {t("student.detail.cancel")}
            </Button>
          ) : null}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="size-4 text-brand" aria-hidden="true" />
            {t("student.detail.timeline")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <StatusTimeline request={r} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MapPin className="size-4 text-brand" aria-hidden="true" />
            {t("student.detail.title")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("student.detail.expected")}
              </dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {formatSmartDateTime(effective.expectedReturnAt, now, tz, lang)}
                {isCorrected("expectedReturnAt") ? correctedBadge : null}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("common.reason")}
              </dt>
              <dd className="mt-0.5 leading-relaxed text-foreground">
                {effective.reasonText}
                {isCorrected("reasonText") ? correctedBadge : null}
              </dd>
            </div>
            {effective.notes ? (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("common.notes")}
                </dt>
                <dd className="mt-0.5 leading-relaxed text-foreground">
                  {effective.notes}
                  {isCorrected("notes") ? correctedBadge : null}
                </dd>
              </div>
            ) : null}
            {isCorrected("destination") ? (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("common.destination")}
                </dt>
                <dd className="mt-0.5 text-foreground">{correctedBadge}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("student.detail.submitted")}
              </dt>
              <dd className="mt-0.5 text-foreground">
                {r.submittedAt ? formatDateTime(r.submittedAt, tz, lang) : "—"}
              </dd>
            </div>
            {r.decidedAt ? (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("student.detail.approved")}
                </dt>
                <dd className="mt-0.5 text-foreground">
                  {formatDateTime(r.decidedAt, tz, lang)}
                  {r.decisionNote && r.state !== "REJECTED" ? ` · ${r.decisionNote}` : ""}
                </dd>
              </div>
            ) : null}
          </dl>
          {r.hasPhotoEvidence ? (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-xs font-medium text-muted-foreground">
              <Camera className="size-3.5" aria-hidden="true" /> {t("student.detail.photoNote")}
            </p>
          ) : null}
          {r.returnEvidence ? (
            <ReturnEvidenceCard evidence={r.returnEvidence} testId="student-return-evidence" />
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("student.detail.eventsTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <MovementEventList events={events} />
        </CardContent>
      </Card>

      {corrections.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("student.detail.correctionsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {corrections.map((c) => (
                <li key={c.id} className="rounded-xl border border-border px-3 py-2.5 text-sm">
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
                  {c.reviewNote ? <p className="mt-1 text-xs text-muted-foreground">{c.reviewNote}</p> : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {canCorrect ? (
        <Button type="button" variant="secondary" size="lg" className="w-full" data-testid="student-detail-correction" onClick={openCorrection}>
          <FilePenLine aria-hidden="true" /> {t("student.detail.requestCorrection")}
        </Button>
      ) : null}

      <ConfirmSheet
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        tone="danger"
        title={t("student.detail.cancelTitle")}
        body={t("student.detail.cancelBody")}
        confirmLabel={t("student.detail.cancel")}
        note={{
          label: t("student.detail.cancelReason"),
          required: false,
          value: cancelReason,
          onChange: setCancelReason,
        }}
        onConfirm={() => {
          const result = perform(
            {
              type: "request.cancel",
              requestId: r.id,
              expectedVersion: r.version,
              reason: cancelReason.trim() || undefined,
            },
            { success: t("result.cancelled") },
          );
          if (result.ok) setCancelOpen(false);
        }}
      />

      <Modal
        open={correctionOpen}
        onOpenChange={setCorrectionOpen}
        title={t("student.detail.correctionTitle")}
        description={t("student.detail.correctionBody")}
        size="md"
        testId="correction-dialog"
        closeLabel={t("common.close")}
      >
        <form className="space-y-4" onSubmit={submitCorrection} noValidate>
          <SelectField
            id="correction-field"
            label={t("student.detail.correctionField")}
            value={field}
            onChange={(e) => onFieldChange(e.target.value as CorrectionField)}
            data-testid="correction-field"
          >
            {CORRECTION_FIELDS.map((f) => (
              <option key={f} value={f}>
                {t(`correction.field.${f}`)}
              </option>
            ))}
          </SelectField>
          {field === "expectedReturnAt" ? (
            <TextField
              id="correction-value"
              type="datetime-local"
              label={t("student.detail.correctionNewValue")}
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              data-testid="correction-value"
            />
          ) : (
            <TextAreaField
              id="correction-value"
              label={t("student.detail.correctionNewValue")}
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              data-testid="correction-value"
            />
          )}
          <TextAreaField
            id="correction-reason"
            label={t("student.detail.correctionReason")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            data-testid="correction-reason"
          />
          {correctionError ? (
            <Alert tone="danger" className="py-2 text-sm">
              {correctionError}
            </Alert>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" size="md" onClick={() => setCorrectionOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="primary" size="md" data-testid="correction-submit">
              {t("student.detail.correctionSubmit")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
