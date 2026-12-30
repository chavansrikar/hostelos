"use client";

import { BookOpen, Camera, DoorOpen, Info, TriangleAlert } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow, useTutorial, useWindowParam } from "@/components/hooks";
import { EasyGate } from "@/components/shared/redirect";
import { EasyPageHeader } from "@/components/shared/shell";
import { GroupMembers } from "@/components/shared/group-members";
import { ReadAloudButton } from "@/components/shared/read-aloud-button";
import { WardenRequestActions } from "@/components/shared/request-actions";
import { TutorialDialog } from "@/components/shared/tutorial-dialog";
import { Alert, Avatar, EmptyState } from "@/components/ui/misc";
import { Badge, CountBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { RequestView } from "@/lib/data/queries";
import { approvedNotExited, pendingRequests, wardenByProfileId } from "@/lib/data/queries";
import { formatSmartDateTime } from "@/lib/domain/time";
import { requestSpeech } from "@/lib/ui-helpers";
import { cn } from "@/lib/utils";

export default function GoingOutPage() {
  return (
    <EasyGate>
      <GoingOutContent />
    </EasyGate>
  );
}

function GoingOutContent() {
  const { db, profile, t, lang } = useApp();
  const now = useNow();
  const highlight = useWindowParam("highlight");
  const tutorial = useTutorial("going-out");
  if (!db || !profile) return null;

  const warden = wardenByProfileId(db, profile.id);
  const hostelIds = warden?.hostelIds ?? [];
  const tz = db.institution.timezone;
  const pending = pendingRequests(db, hostelIds);
  const ready = approvedNotExited(db, hostelIds);

  const renderCard = (view: RequestView, variant: "pending" | "ready") => {
    const r = view.request;
    const active = highlight === r.id;
    const speech = requestSpeech(view, now, tz, lang, t);
    return (
      <Card
        key={r.id}
        data-testid={`${variant}-card-${r.id}`}
        className={cn(
          "overflow-hidden",
          r.isEmergency && "border-danger/50",
          active && "ring-4 ring-brand/40",
        )}
      >
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <Avatar name={view.studentName} src={view.profile?.avatarUrl} size="md" />
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-bold leading-tight text-foreground sm:text-xl">{view.studentName}</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t("common.room")} {view.roomNumber} · {view.hostelName}
              </p>
            </div>
            {r.isEmergency ? (
              <Badge tone="danger" size="md" className="uppercase tracking-wide" data-testid="emergency-badge">
                <TriangleAlert className="size-3.5" aria-hidden="true" />
                {t("warden.goingOut.emergency")}
              </Badge>
            ) : null}
          </div>

          <GroupMembers
            participants={view.participants}
            leadStudentId={r.studentId}
            testId={`group-members-${r.id}`}
          />

          {r.isEmergency ? (
            <Alert tone="danger" className="py-2.5 text-sm">
              {r.reasonText}
            </Alert>
          ) : null}

          <dl className="grid gap-x-4 gap-y-3 rounded-2xl bg-surface-2/70 p-3.5 text-base sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("warden.goingOut.destination")}
              </dt>
              <dd className="mt-0.5 font-semibold leading-snug text-foreground">{r.destination}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("warden.goingOut.reason")}
              </dt>
              <dd className="mt-0.5 font-semibold leading-snug text-foreground">
                {t(`reason.${r.reasonCategory}`)}
                {r.academicSubcategory ? (
                  <Badge tone="info" className="ml-1.5 align-middle" data-testid={`subcategory-${r.id}`}>
                    {t(`subcategory.${r.academicSubcategory}` as Parameters<typeof t>[0])}
                  </Badge>
                ) : null}
                {!r.isEmergency ? <span className="block text-sm font-normal text-muted-foreground">{r.reasonText}</span> : null}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("warden.goingOut.expected")}
              </dt>
              <dd className="mt-0.5 font-semibold leading-snug text-foreground">
                {formatSmartDateTime(r.expectedReturnAt, now, tz, lang)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("warden.goingOut.requested")}
              </dt>
              <dd className="mt-0.5 font-semibold leading-snug text-foreground">
                {formatSmartDateTime(r.submittedAt ?? r.createdAt, now, tz, lang)}
              </dd>
            </div>
            {r.notes ? (
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("common.notes")}</dt>
                <dd className="mt-0.5 text-sm leading-relaxed text-foreground">{r.notes}</dd>
              </div>
            ) : null}
            {r.hasPhotoEvidence ? (
              <div className="sm:col-span-2">
                <Badge tone="info">
                  <Camera className="size-3.5" aria-hidden="true" />
                  {t("student.new.photoAdded")}
                </Badge>
              </div>
            ) : null}
          </dl>

          <div className="space-y-2">
            <ReadAloudButton
              text={speech}
              label={t("warden.goingOut.readAloud")}
              size="easy"
              className="w-full"
              testId={`read-aloud-${r.id}`}
            />
            <WardenRequestActions view={view} easy />
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div>
      <EasyPageHeader
        title={t("warden.goingOut.title")}
        subtitle={t("warden.goingOut.subtitle")}
        actions={
          <Button
            type="button"
            variant="ghost"
            size="md"
            data-testid="replay-tutorial"
            onClick={() => tutorial.setOpen(true)}
            className="text-brand"
          >
            <BookOpen aria-hidden="true" />
            {t("warden.goingOut.replayTutorial")}
          </Button>
        }
      />

      <Alert tone="info" className="mb-5" icon={Info}>
        {t("warden.goingOut.hint")}
      </Alert>

      {/* Ready to leave — confirm at gate */}
      <section aria-labelledby="ready-heading" className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="ready-heading" className="flex items-center gap-2 text-xl font-bold text-foreground">
            <DoorOpen className="size-5 text-info" aria-hidden="true" />
            {t("warden.goingOut.ready")}
          </h2>
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-info" data-testid="ready-count">
            <CountBadge count={ready.length} tone="brand" />
            {t("warden.goingOut.badgeReady", { count: ready.length })}
          </span>
        </div>
        {ready.length === 0 ? (
          <EmptyState icon={DoorOpen} title={t("warden.goingOut.emptyReady")} />
        ) : (
          <div className="space-y-4">{ready.map((view) => renderCard(view, "ready"))}</div>
        )}
      </section>

      {/* Pending approvals */}
      <section aria-labelledby="pending-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="pending-heading" className="text-xl font-bold text-foreground">
            {t("warden.goingOut.pending")}
          </h2>
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground" data-testid="pending-count">
            <CountBadge count={pending.length} tone="warning" />
            {t("warden.goingOut.counter", { count: pending.length })}
          </span>
        </div>
        {pending.length === 0 ? (
          <EmptyState icon={DoorOpen} title={t("warden.goingOut.emptyPending")} />
        ) : (
          <div className="space-y-4">{pending.map((view) => renderCard(view, "pending"))}</div>
        )}
      </section>

      <TutorialDialog
        open={tutorial.open}
        onOpenChange={tutorial.setOpen}
        tutorial="going-out"
        onFinish={tutorial.markSeen}
      />
    </div>
  );
}
