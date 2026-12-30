"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CalendarClock, Info, Save, Send, TriangleAlert } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow, useWindowParam } from "@/components/hooks";
import { GroupMemberPicker } from "@/components/shared/group-member-picker";
import { PhotoCapture } from "@/components/shared/photo-capture";
import { VoiceInputButton } from "@/components/shared/voice-input-button";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChipGroup, TextAreaField, TextField } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { activeRequestOfStudent, studentByProfileId } from "@/lib/data/queries";
import { fetchGroupMates, isNeonBackend, searchDemoMates, type GroupMate } from "@/lib/data/mates";
import { resolveParticipants } from "@/lib/domain/group";
import type { AcademicSubcategory, ExitRequest, ReasonCategory } from "@/lib/domain/types";
import { ACADEMIC_CATEGORIES, ACADEMIC_SUBCATEGORIES, REASON_CATEGORIES } from "@/lib/domain/types";
import type { DraftInput, ExitRequestInput } from "@/lib/domain/validation";
import {
  addDaysToDateKey,
  dateKeyInTz,
  timeKeyInTz,
  zonedDateTimeToUtc,
  zonedParts,
} from "@/lib/domain/time";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export default function StudentNewRequestPage() {
  const { db, profile, t, lang, perform } = useApp();
  const router = useRouter();
  const now = useNow(30_000);
  const editParam = useWindowParam("edit");
  const resubmitParam = useWindowParam("resubmit");

  const student = db && profile ? studentByProfileId(db, profile.id) : null;
  const mode: "new" | "edit" | "resubmit" = resubmitParam ? "resubmit" : editParam ? "edit" : "new";
  const sourceId = resubmitParam || editParam;

  const sourceReq: ExitRequest | null = useMemo(() => {
    if (!db || !student || !sourceId) return null;
    const found = db.requests.find((r) => r.id === sourceId && r.studentId === student.id);
    return found ?? null;
  }, [db, student, sourceId]);

  const [reasonCategory, setReasonCategory] = useState<ReasonCategory | "">("");
  const [academicSubcategory, setAcademicSubcategory] = useState<AcademicSubcategory | "">("");
  const [destination, setDestination] = useState("");
  const [reasonText, setReasonText] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [isEmergency, setIsEmergency] = useState(false);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [summary, setSummary] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [members, setMembers] = useState<GroupMate[]>([]);
  const loadedRef = useRef<string | null>(null);

  const tz = db?.institution.timezone ?? "Asia/Kolkata";

  const searchMates = useCallback(
    (query: string, signal?: AbortSignal): Promise<GroupMate[]> => {
      if (!db || !student) return Promise.resolve([]);
      if (isNeonBackend()) return fetchGroupMates(query, signal);
      return Promise.resolve(searchDemoMates(db, student.id, query));
    },
    [db, student],
  );

  useEffect(() => {
    if (!sourceReq || !db || loadedRef.current === sourceReq.id) return;
    loadedRef.current = sourceReq.id;
    setReasonCategory(sourceReq.reasonCategory);
    setAcademicSubcategory(sourceReq.academicSubcategory ?? "");
    setDestination(sourceReq.destination);
    setReasonText(sourceReq.reasonText);
    setNotes(sourceReq.notes);
    setIsEmergency(sourceReq.isEmergency);
    const p = zonedParts(sourceReq.expectedReturnAt, tz);
    setDate(`${p.year}-${pad(p.month)}-${pad(p.day)}`);
    setTime(`${pad(p.hour)}:${pad(p.minute)}`);
    setMembers(
      resolveParticipants(db, sourceReq)
        .filter((p) => !p.isLead)
        .map((p) => ({ id: p.studentId, fullName: p.fullName, rollNo: p.rollNo, roomNumber: p.roomNumber })),
    );
  }, [sourceReq, tz, db]);

  if (!db || !profile) return null;
  if (!student) return null;

  const active = activeRequestOfStudent(db, student.id);
  const isDuplicate = !!active && active.id !== sourceReq?.id;

  const header = (
    <div>
      <h1 className="text-2xl font-bold leading-tight tracking-tight text-foreground">
        {mode === "new" ? t("student.new.title") : t("student.new.editTitle")}
      </h1>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t("student.new.subtitle")}</p>
    </div>
  );

  if (sourceId && !sourceReq) {
    return (
      <div className="space-y-4" data-testid="student-new-page">
        {header}
        <Alert tone="danger" title={t("error.NOT_FOUND")} />
        <Button asChild variant="secondary" size="lg" className="w-full">
          <Link href="/student">{t("common.back")}</Link>
        </Button>
      </div>
    );
  }

  if (sourceReq) {
    const wrongState =
      (mode === "edit" && sourceReq.state !== "DRAFT") ||
      (mode === "resubmit" && sourceReq.state !== "NEEDS_CLARIFICATION");
    if (wrongState) {
      return (
        <div className="space-y-4" data-testid="student-new-page">
          {header}
          <Alert tone="danger" title={t("error.INVALID_TRANSITION")} />
          <Button asChild variant="primary" size="lg" className="w-full">
            <Link href={`/student/requests/${sourceReq.id}`}>{t("student.home.viewActive")}</Link>
          </Button>
        </div>
      );
    }
  }

  if (isDuplicate && active) {
    const activeHref =
      active.studentId === student.id && active.state === "DRAFT"
        ? `/student/new?edit=${active.id}`
        : `/student/requests/${active.id}`;
    return (
      <div className="space-y-4" data-testid="student-new-page">
        {header}
        <Alert tone="warning" title={t("student.new.duplicate")} data-testid="duplicate-alert">
          <p>{active.destination || t("stateShort.DRAFT")}</p>
        </Alert>
        <Button asChild variant="primary" size="lg" className="w-full">
          <Link href={activeHref} data-testid="go-active-request">
            {t("student.home.viewActive")}
          </Link>
        </Button>
        <Button asChild variant="secondary" size="lg" className="w-full">
          <Link href="/student">{t("common.back")}</Link>
        </Button>
      </div>
    );
  }

  const clearError = (key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFormError(null);
  };

  const setPresetOffset = (minutes: number) => {
    const target = new Date(now.getTime() + minutes * 60_000);
    setDate(dateKeyInTz(target, tz));
    setTime(timeKeyInTz(target, tz));
    clearError("when");
  };

  const setPresetWall = (dayOffset: number, hour: number, minute: number) => {
    const todayKey = dateKeyInTz(now, tz);
    setDate(addDaysToDateKey(todayKey, dayOffset));
    setTime(`${pad(hour)}:${pad(minute)}`);
    clearError("when");
  };

  const setPresetTodayNine = () => {
    const todayKey = dateKeyInTz(now, tz);
    const nineToday = zonedDateTimeToUtc(todayKey, "21:00", tz);
    if (nineToday && nineToday.getTime() > now.getTime()) {
      setDate(todayKey);
      setTime("21:00");
    } else {
      setDate(addDaysToDateKey(todayKey, 1));
      setTime("21:00");
    }
    clearError("when");
  };

  const validate = (): ExitRequestInput | null => {
    const next: Record<string, boolean> = {};
    if (!destination.trim()) next.destination = true;
    if (!reasonCategory) next.reason = true;
    const isAcademic = !!reasonCategory && ACADEMIC_CATEGORIES.includes(reasonCategory);
    if (isAcademic && !academicSubcategory) next.academicSubcategory = true;
    if (reasonText.trim().length < 3) next.reasonText = true;
    const returnAt = zonedDateTimeToUtc(date, time, tz);
    if (!returnAt) {
      next.when = true;
    } else {
      const diff = returnAt.getTime() - now.getTime();
      if (diff <= 0 || diff > 30 * 24 * 3600 * 1000) next.when = true;
    }
    setErrors(next);
    const hasErrors = Object.keys(next).length > 0;
    setSummary(hasErrors);
    if (hasErrors || !reasonCategory || !returnAt) return null;
    return {
      destination: destination.trim(),
      reasonCategory,
      academicSubcategory: isAcademic ? academicSubcategory || null : null,
      reasonText: reasonText.trim(),
      expectedReturnAt: returnAt.toISOString(),
      notes: notes.trim(),
      hasPhotoEvidence: !!photo,
      isEmergency,
      memberIds: members.map((m) => m.id),
    };
  };

  const handleActionError = (error: { code: string; field?: string }) => {
    if (error.field === "memberIds") {
      setErrors((prev) => ({ ...prev, memberIds: true }));
      return;
    }
    setFormError(t(`error.${error.code}` as Parameters<typeof t>[0]));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const input = validate();
    if (!input) return;

    if (mode === "resubmit" && sourceReq) {
      const result = perform(
        { type: "request.resubmit", requestId: sourceReq.id, expectedVersion: sourceReq.version, input },
        { success: t("result.resubmitted"), suppressError: true },
      );
      if (result.ok) {
        router.push(`/student/requests/${sourceReq.id}`);
      } else {
        handleActionError(result.error);
      }
      return;
    }

    const result = perform({ type: "request.submit", input }, { success: t("result.submitted"), suppressError: true });
    if (result.ok) {
      const mine = result.db.requests.filter((r) => r.studentId === student.id);
      mine.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const created = mine[0];
      router.push(created ? `/student/requests/${created.id}` : "/student");
    } else {
      handleActionError(result.error);
    }
  };

  const onSaveDraft = () => {
    setFormError(null);
    const returnAt = zonedDateTimeToUtc(date, time, tz);
    const isAcademic = !!reasonCategory && ACADEMIC_CATEGORIES.includes(reasonCategory);
    const draft: DraftInput = {
      destination: destination.trim() || undefined,
      reasonCategory: reasonCategory || undefined,
      academicSubcategory: isAcademic && academicSubcategory ? academicSubcategory : null,
      reasonText: reasonText.trim() || undefined,
      expectedReturnAt: returnAt ? returnAt.toISOString() : undefined,
      notes: notes.trim(),
      hasPhotoEvidence: !!photo,
      isEmergency,
      memberIds: members.map((m) => m.id),
    };
    const result = perform({ type: "request.saveDraft", input: draft }, { success: t("result.draftSaved"), suppressError: true });
    if (result.ok) {
      const draftReq = result.db.requests.find((r) => r.studentId === student.id && r.state === "DRAFT");
      router.push(draftReq ? `/student/requests/${draftReq.id}` : "/student");
    } else {
      handleActionError(result.error);
    }
  };

  return (
    <form className="space-y-4" onSubmit={onSubmit} noValidate data-testid="student-new-page">
      {header}

      {mode === "resubmit" && sourceReq?.clarificationNote ? (
        <Alert tone="warning" title={t("student.new.clarificationNote")} data-testid="clarification-note">
          {sourceReq.clarificationNote}
        </Alert>
      ) : null}
      {mode === "edit" ? (
        <Alert tone="info" data-testid="draft-loaded">
          {t("student.new.draftLoaded")}
        </Alert>
      ) : null}
      {summary ? (
        <Alert tone="danger" icon={AlertCircle} data-testid="new-error-summary">
          {t("student.new.errorSummary")}
        </Alert>
      ) : null}
      {formError ? (
        <Alert tone="danger" data-testid="form-error">
          {formError}
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("student.new.reasonCategory")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <ChipGroup<ReasonCategory>
            ariaLabel={t("student.new.reasonCategory")}
            value={reasonCategory || null}
            onChange={(value) => {
              setReasonCategory(value);
              if (!ACADEMIC_CATEGORIES.includes(value)) {
                setAcademicSubcategory("");
                clearError("academicSubcategory");
              }
              clearError("reason");
            }}
            columns={3}
            testIdPrefix="reason-category"
            options={REASON_CATEGORIES.map((c) => ({
              value: c,
              label: t(`reason.${c}`),
            }))}
          />
          {errors.reason ? (
            <p className="text-sm font-medium text-danger" role="alert">
              {t("student.new.chooseReason")}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {reasonCategory && ACADEMIC_CATEGORIES.includes(reasonCategory) ? (
        <Card data-testid="academic-subcategory-card">
          <CardHeader>
            <CardTitle className="text-base">{t("student.new.academicSubcategory")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <ChipGroup<AcademicSubcategory>
              ariaLabel={t("student.new.academicSubcategory")}
              value={academicSubcategory || null}
              onChange={(value) => {
                setAcademicSubcategory(value);
                clearError("academicSubcategory");
              }}
              columns={3}
              testIdPrefix="academic-subcategory"
              options={ACADEMIC_SUBCATEGORIES.map((s) => ({
                value: s,
                label: t(`subcategory.${s}`),
              }))}
            />
            {errors.academicSubcategory ? (
              <p className="text-sm font-medium text-danger" role="alert">
                {t("student.new.chooseSubcategory")}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="space-y-4 p-4">
          <TextField
            id="destination"
            label={t("student.new.destination")}
            required
            value={destination}
            onChange={(e) => {
              setDestination(e.target.value);
              clearError("destination");
            }}
            error={errors.destination ? t("error.VALIDATION") : undefined}
            maxLength={200}
            autoComplete="off"
            data-testid="input-destination"
          />

          <div className="space-y-2">
            <TextAreaField
              id="reason-text"
              label={t("student.new.reasonText")}
              required
              value={reasonText}
              onChange={(e) => {
                setReasonText(e.target.value);
                clearError("reasonText");
              }}
              error={errors.reasonText ? t("error.VALIDATION") : undefined}
              hint={t("student.new.voiceFieldHint")}
              maxLength={1000}
              data-testid="input-reason-text"
            />
            <VoiceInputButton
              testId="voice-reason"
              size="md"
              label={t("voice.micStart")}
              onTranscript={(text) => {
                setReasonText((prev) => (prev ? `${prev} ${text}` : text));
                clearError("reasonText");
              }}
            />
          </div>

          <TextAreaField
            id="notes"
            label={t("student.new.notes")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            data-testid="input-notes"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="size-4 text-brand" aria-hidden="true" />
            {t("student.new.expectedReturn")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <TextField
              id="return-date"
              type="date"
              label={t("student.new.date")}
              required
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                clearError("when");
              }}
              error={errors.when ? t("error.VALIDATION") : undefined}
              data-testid="input-date"
            />
            <TextField
              id="return-time"
              type="time"
              label={t("student.new.time")}
              required
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                clearError("when");
              }}
              data-testid="input-time"
            />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("student.new.quickPresets")}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="secondary" size="md" data-testid="preset-2h" onClick={() => setPresetOffset(120)}>
                {t("student.new.preset2h")}
              </Button>
              <Button type="button" variant="secondary" size="md" data-testid="preset-4h" onClick={() => setPresetOffset(240)}>
                {t("student.new.preset4h")}
              </Button>
              <Button type="button" variant="secondary" size="md" data-testid="preset-today-9" onClick={setPresetTodayNine}>
                {t("student.new.presetToday9")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                data-testid="preset-tomorrow-9"
                onClick={() => setPresetWall(1, 9, 0)}
              >
                {t("student.new.presetTomorrow9")}
              </Button>
            </div>
            {date && time ? (
              <p className="mt-2 text-sm text-muted-foreground" data-testid="return-preview">
                {t("common.expectedReturn")}: {zonedDateTimeToUtc(date, time, tz)?.toLocaleString(lang === "en" ? "en-IN" : lang === "te" ? "te-IN" : "hi-IN", { timeZone: tz }) ??
                  `${date} ${time}`}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <GroupMemberPicker
        lead={{
          fullName: profile.fullName,
          rollNo: student.rollNo,
          roomNumber: (student.roomId ? db.rooms.find((r) => r.id === student.roomId)?.number : "") ?? "",
        }}
        selected={members}
        onChange={setMembers}
        onSearch={searchMates}
        error={!!errors.memberIds}
        onClearError={() => clearError("memberIds")}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("student.new.photo")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs leading-relaxed text-muted-foreground">{t("student.new.photoHint")}</p>
          <PhotoCapture photo={photo} onChange={setPhoto} onNotice={(msg) => setPhotoNotice(msg)} />
          {photoNotice ? null : photo ? (
            <p className="text-xs font-medium text-success-700">{t("student.new.photoAdded")}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card className={isEmergency ? "border-danger/50" : undefined}>
        <CardContent className="p-2 sm:p-3">
          <Switch
            id="emergency"
            data-testid="input-emergency"
            checked={isEmergency}
            onCheckedChange={setIsEmergency}
            label={
              <span className="inline-flex items-center gap-1.5">
                <TriangleAlert className={isEmergency ? "size-4 text-danger" : "size-4 text-muted-foreground"} aria-hidden="true" />
                {t("student.new.emergency")}
              </span>
            }
            description={t("student.new.emergencyHint")}
          />
        </CardContent>
      </Card>

      <div className="space-y-2 pb-2">
        <Button type="submit" variant="primary" size="xl" className="w-full" data-testid="submit-request">
          <Send aria-hidden="true" />
          {mode === "resubmit" ? t("student.new.resubmit") : t("student.new.submit")}
        </Button>
        {mode !== "resubmit" ? (
          <Button type="button" variant="secondary" size="lg" className="w-full" data-testid="save-draft" onClick={onSaveDraft}>
            <Save aria-hidden="true" /> {t("student.new.saveDraft")}
          </Button>
        ) : null}
        <Button asChild variant="ghost" size="md" className="w-full">
          <Link href="/student">{t("common.cancel")}</Link>
        </Button>
      </div>

      <Alert tone="info" className="text-xs" icon={Info}>
        {t("voice.confirmNote")}
      </Alert>
    </form>
  );
}
