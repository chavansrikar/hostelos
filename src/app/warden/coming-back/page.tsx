"use client";

import { BookOpen, Clock, DoorOpen, LogOut } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow, useTutorial } from "@/components/hooks";
import { EasyGate } from "@/components/shared/redirect";
import { EasyPageHeader } from "@/components/shared/shell";
import { GroupMembers } from "@/components/shared/group-members";
import { ReadAloudButton } from "@/components/shared/read-aloud-button";
import { WardenRequestActions } from "@/components/shared/request-actions";
import { TutorialDialog } from "@/components/shared/tutorial-dialog";
import { Avatar, EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { RequestView } from "@/lib/data/queries";
import { outsideRequests, returnConfirmations, wardenByProfileId } from "@/lib/data/queries";
import { formatSmartDateTime, formatTime } from "@/lib/domain/time";
import { minutesLateLabel, requestSpeech } from "@/lib/ui-helpers";
import { cn } from "@/lib/utils";

export default function ComingBackPage() {
  return (
    <EasyGate>
      <ComingBackContent />
    </EasyGate>
  );
}

function ComingBackContent() {
  const { db, profile, t, lang } = useApp();
  const now = useNow();
  const tutorial = useTutorial("coming-back");
  if (!db || !profile) return null;

  const warden = wardenByProfileId(db, profile.id);
  const hostelIds = warden?.hostelIds ?? [];
  const tz = db.institution.timezone;
  const waiting = returnConfirmations(db, hostelIds);
  const outside = outsideRequests(db, hostelIds).filter(
    (v) => v.request.state === "EXIT_VERIFIED" || v.request.state === "OVERDUE",
  );

  const renderOutsideCard = (view: RequestView) => {
    const r = view.request;
    const late = r.state === "OVERDUE";
    const speech = requestSpeech(view, now, tz, lang, t);
    return (
      <Card key={r.id} data-testid={`return-outside-card-${r.id}`} className={cn(late && "border-danger/50 bg-danger-50/30")}>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <Avatar name={view.studentName} src={view.profile?.avatarUrl} />
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-bold leading-tight text-foreground">{view.studentName}</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t("common.room")} {view.roomNumber} · {view.hostelName}
              </p>
            </div>
            {late ? (
              <Badge tone="danger" size="md" className="uppercase tracking-wide">
                {t("warden.comingBack.late")}
              </Badge>
            ) : null}
          </div>
          <GroupMembers
            participants={view.participants}
            leadStudentId={r.studentId}
            testId={`group-members-${r.id}`}
          />
          <div className="rounded-2xl bg-surface-2/70 p-3.5 text-base">
            <p className="text-sm text-muted-foreground">{t("warden.outside.expected")}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 font-semibold text-foreground">
              <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
              {formatSmartDateTime(r.expectedReturnAt, now, tz, lang)}
              {late ? (
                <span className="font-bold text-danger">
                  · {t("warden.comingBack.lateExpected", { time: formatTime(r.expectedReturnAt, tz, lang) })}
                </span>
              ) : null}
            </p>
            {late ? <p className="mt-1 text-sm font-semibold text-danger">+{minutesLateLabel(r.expectedReturnAt, now, lang)}</p> : null}
            <p className="mt-1 text-sm text-muted-foreground">{r.destination}</p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <Badge tone="neutral">{t(`reason.${r.reasonCategory}`)}</Badge>
              {r.academicSubcategory ? (
                <Badge tone="info" data-testid={`subcategory-${r.id}`}>
                  {t(`subcategory.${r.academicSubcategory}` as Parameters<typeof t>[0])}
                </Badge>
              ) : null}
            </p>
          </div>
          <div className="space-y-2">
            <ReadAloudButton text={speech} size="easy" className="w-full" testId={`read-aloud-${r.id}`} />
            <WardenRequestActions view={view} easy />
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderWaitingCard = (view: RequestView) => {
    const r = view.request;
    const speech = requestSpeech(view, now, tz, lang, t);
    const confirmedAt = r.returnConfirmedAt ?? r.updatedAt;
    return (
      <Card key={r.id} data-testid={`return-waiting-card-${r.id}`} className="border-warning/40">
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <Avatar name={view.studentName} src={view.profile?.avatarUrl} />
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-bold leading-tight text-foreground">{view.studentName}</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t("common.room")} {view.roomNumber} · {view.hostelName}
              </p>
            </div>
            {r.overdueFlaggedAt ? (
              <Badge tone="danger" size="md" className="uppercase tracking-wide">
                {t("warden.comingBack.late")}
              </Badge>
            ) : null}
          </div>
          <GroupMembers
            participants={view.participants}
            leadStudentId={r.studentId}
            testId={`group-members-${r.id}`}
          />
          <div className="rounded-2xl bg-warning-50 p-3.5 text-base leading-relaxed text-foreground">
            <p className="font-semibold">
              {t("warden.comingBack.studentSaysBack", { time: formatSmartDateTime(confirmedAt, now, tz, lang) })}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("warden.comingBack.expectedAt", { time: formatTime(r.expectedReturnAt, tz, lang) })} · {r.destination}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <Badge tone="neutral">{t(`reason.${r.reasonCategory}`)}</Badge>
              {r.academicSubcategory ? (
                <Badge tone="info" data-testid={`subcategory-${r.id}`}>
                  {t(`subcategory.${r.academicSubcategory}` as Parameters<typeof t>[0])}
                </Badge>
              ) : null}
            </p>
          </div>
          <div className="space-y-2">
            <ReadAloudButton text={speech} size="easy" className="w-full" testId={`read-aloud-${r.id}`} />
            <WardenRequestActions view={view} easy />
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div>
      <EasyPageHeader
        title={t("warden.comingBack.title")}
        subtitle={t("warden.comingBack.subtitle")}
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
            {t("warden.comingBack.replayTutorial")}
          </Button>
        }
      />

      <section aria-labelledby="waiting-heading" className="mb-8">
        <h2 id="waiting-heading" className="mb-3 flex items-center gap-2 text-xl font-bold text-foreground">
          <LogOut className="size-5 text-warning" aria-hidden="true" />
          {t("warden.comingBack.waiting")}
        </h2>
        {waiting.length === 0 ? (
          <EmptyState icon={LogOut} title={t("warden.comingBack.emptyWaiting")} />
        ) : (
          <div className="space-y-4">{waiting.map(renderWaitingCard)}</div>
        )}
      </section>

      <section aria-labelledby="outside-list-heading">
        <h2 id="outside-list-heading" className="mb-3 flex items-center gap-2 text-xl font-bold text-foreground">
          <DoorOpen className="size-5 text-info" aria-hidden="true" />
          {t("warden.comingBack.outside")}
        </h2>
        {outside.length === 0 ? (
          <EmptyState icon={DoorOpen} title={t("warden.comingBack.emptyOutside")} />
        ) : (
          <div className="space-y-4">{outside.map(renderOutsideCard)}</div>
        )}
      </section>

      <TutorialDialog
        open={tutorial.open}
        onOpenChange={tutorial.setOpen}
        tutorial="coming-back"
        onFinish={tutorial.markSeen}
      />
    </div>
  );
}
