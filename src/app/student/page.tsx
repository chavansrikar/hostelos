"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CalendarClock,
  LifeBuoy,
  MapPin,
  Megaphone,
  Plus,
  Printer,
  ShieldAlert,
  TriangleAlert,
  UtensilsCrossed,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { GroupMembers } from "@/components/shared/group-members";
import { StudentReturnPanel } from "@/components/shared/return-panel";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert } from "@/components/ui/misc";
import { formatSmartDateTime } from "@/lib/domain/time";
import {
  activeEmergencyOfStudent,
  activeRequestOfStudent,
  announcementsForProfile,
  requestView,
  requestsOfStudent,
  studentByProfileId,
} from "@/lib/data/queries";
import { cn } from "@/lib/utils";

export default function StudentHomePage() {
  const { db, profile, t, lang } = useApp();
  const now = useNow();
  if (!db || !profile) return null;
  const student = studentByProfileId(db, profile.id);
  if (!student) return null;
  const tz = db.institution.timezone;
  const hostel = db.hostels.find((h) => h.id === student.hostelId);
  const room = student.roomId ? db.rooms.find((r) => r.id === student.roomId) : null;
  const active = activeRequestOfStudent(db, student.id);
  const activeView = active ? requestView(db, active.id) : null;
  const activeEmergency = activeEmergencyOfStudent(db, student.id);
  const isLead = !!active && active.studentId === student.id;
  const canConfirmReturnHere =
    active?.state === "EXIT_VERIFIED" && activeView !== null && isLead;
  const previous = requestsOfStudent(db, student.id).find((r) => r.id !== active?.id);
  const announcements = announcementsForProfile(db, profile.id);
  const firstName = profile.fullName.split(" ")[0];

  let statusMessage = t("student.home.inside", { hostel: hostel?.name ?? "hostel" });
  let tone: "neutral" | "info" | "success" | "warning" | "danger" | "brand" | "violet" = "success";
  if (active) {
    switch (active.state) {
      case "DRAFT":
        statusMessage = t("student.detail.draftHint");
        tone = "neutral";
        break;
      case "PENDING":
        statusMessage = t("student.home.pending");
        tone = "warning";
        break;
      case "NEEDS_CLARIFICATION":
        statusMessage = t("student.home.clarification");
        tone = "warning";
        break;
      case "APPROVED":
        statusMessage = t("student.home.approved");
        tone = "brand";
        break;
      case "EXIT_VERIFIED":
        statusMessage = t("student.home.outside", { time: formatSmartDateTime(active.expectedReturnAt, now, tz, lang) });
        tone = "info";
        break;
      case "OVERDUE":
        statusMessage = t("student.home.overdue", { time: formatSmartDateTime(active.expectedReturnAt, now, tz, lang) });
        tone = "danger";
        break;
      case "RETURN_PENDING":
        statusMessage = t("student.home.returnPending");
        tone = "violet";
        break;
      default:
        break;
    }
  } else if (previous && (previous.state === "REJECTED" || previous.state === "CANCELLED")) {
    statusMessage = t("student.home.inside", { hostel: hostel?.name ?? "hostel" });
  }

  const heroTone: Record<string, string> = {
    success: "border-success/30 bg-success-50/70",
    warning: "border-warning/40 bg-warning-50/70",
    danger: "border-danger/40 bg-danger-50/70",
    brand: "border-brand/30 bg-brand-50/70",
    info: "border-info/30 bg-info-50/70",
    violet: "border-violet/30 bg-violet-50/70",
    neutral: "border-border bg-surface-2/70",
  };

  const editHref =
    active && isLead
      ? active.state === "DRAFT"
        ? `/student/new?edit=${active.id}`
        : active.state === "NEEDS_CLARIFICATION"
          ? `/student/new?resubmit=${active.id}`
          : null
      : null;

  return (
    <div className="space-y-4" data-testid="student-home">
      <div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">{t("student.home.eyebrow")}</p>
        <h1 className="mt-1 font-display text-2xl font-bold leading-tight tracking-tight text-foreground">
          {t("student.home.greeting", { name: firstName })}
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {hostel?.name ?? "—"}
          {room ? ` · ${t("common.room")} ${room.number}` : ""}
        </p>
      </div>

      {activeEmergency ? (
        <Link
          href="/student/emergency"
          data-testid="home-emergency-active-banner"
          className="focus-ring flex items-center gap-3 rounded-2xl border-2 border-danger bg-danger-50 p-4"
        >
          <ShieldAlert className="size-6 shrink-0 text-danger" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-danger">{t("student.home.emergencyActive")}</span>
            <span className="block text-xs text-foreground/80">
              {t(`student.emergency.type.${activeEmergency.type}` as Parameters<typeof t>[0])} ·{" "}
              {t(`student.emergency.status.${activeEmergency.status}` as Parameters<typeof t>[0], {
                name:
                  (activeEmergency.acknowledgedBy && activeEmergency.status === "acknowledged"
                    ? db.profiles.find((p) => p.id === activeEmergency.acknowledgedBy)?.fullName
                    : "") ?? "",
              })}
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-danger" aria-hidden="true" />
        </Link>
      ) : null}

      <section
        aria-label={t("student.home.statusTitle")}
        data-testid="home-status-card"
        data-tone={tone}
        className={cn(
          "hos-student-status rounded-3xl border p-4 shadow-card",
          heroTone[tone] ?? heroTone.neutral,
        )}
      >
        <div className="relative flex items-start gap-3">
          <span className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-2xl bg-surface text-foreground shadow-sm ring-1 ring-border">
            {tone === "danger" ? (
              <TriangleAlert className="size-5 text-danger" aria-hidden="true" />
            ) : tone === "warning" ? (
              <CalendarClock className="size-5 text-warning" aria-hidden="true" />
            ) : (
              <MapPin className="size-5 text-brand" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("student.home.statusTitle")}
            </p>
            {active ? (
              <div className="mt-1">
                <StatusBadge state={active.state} short />
              </div>
            ) : null}
            <p className="mt-1.5 text-base font-semibold leading-snug text-foreground" data-testid="home-status-message">
              {statusMessage}
            </p>
          </div>
        </div>
      </section>

      {activeView && active ? (
        <Card data-testid="home-active-request" className="rounded-3xl">
          <CardContent className="space-y-3 p-4">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {t("student.home.activeTitle")}
            </p>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-lg font-bold leading-snug text-foreground">{active.destination}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {t("common.expectedReturn")}:{" "}
                  {formatSmartDateTime(active.expectedReturnAt, now, tz, lang)}
                </p>
              </div>
              <StatusBadge state={active.state} />
            </div>
            {!isLead ? (
              <Alert tone="info" className="py-2 text-sm" data-testid="home-companion-notice">
                {t("group.companionNotice")}
              </Alert>
            ) : null}
            <GroupMembers
              participants={activeView.participants}
              leadStudentId={active.studentId}
              currentStudentId={student.id}
              testId="home-group"
            />
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="primary" size="lg" className="flex-1">
                <Link href={`/student/requests/${active.id}`} data-testid="home-view-active">
                  {t("student.home.viewActive")} <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              {editHref ? (
                <Button asChild variant="secondary" size="lg" className="flex-1">
                  <Link href={editHref} data-testid="home-edit-active">
                    {active.state === "DRAFT" ? t("common.edit") : t("student.detail.editResubmit")}
                  </Link>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {canConfirmReturnHere && activeView ? <StudentReturnPanel view={activeView} /> : null}

      {!active ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{t("student.home.noActive")}</p>
            <Button asChild variant="primary" size="xl" className="w-full">
              <Link href="/student/new" data-testid="home-request-exit">
                <Plus aria-hidden="true" /> {t("student.home.requestExit")}
              </Link>
            </Button>
            {previous?.state === "REJECTED" ? (
              <p className="text-xs text-muted-foreground">{t("student.home.rejected")}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/student/emergency"
          data-testid="home-emergency"
          className="hos-student-status focus-ring flex flex-col gap-1 rounded-3xl border border-danger/30 bg-danger-50/70 p-4 transition-colors hover:bg-danger-50"
          data-tone="danger"
        >
          <ShieldAlert className="relative size-6 text-danger" aria-hidden="true" />
          <span className="relative text-base font-bold text-danger">{t("student.home.emergency")}</span>
          <span className="relative text-xs leading-snug text-foreground/80">{t("student.home.emergencySub")}</span>
        </Link>
        <Link
          href="/student/help"
          data-testid="home-help"
          className="hos-student-status focus-ring flex flex-col gap-1 rounded-3xl border border-border bg-surface p-4 transition-colors hover:bg-surface-2"
          data-tone="brand"
        >
          <LifeBuoy className="relative size-6 text-brand" aria-hidden="true" />
          <span className="relative text-base font-bold text-foreground">{t("common.help")}</span>
          <span className="relative text-xs leading-snug text-muted-foreground">{t("student.help.guideTitle")}</span>
        </Link>
      </div>

      <section aria-labelledby="modules-shortcut-heading" data-testid="home-modules">
        <h2 id="modules-shortcut-heading" className="mb-2 text-base font-semibold text-foreground">
          {t("nav.modules")}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            href="/modules/canteen"
            data-testid="home-module-canteen"
            className="hos-student-status focus-ring flex min-h-20 items-center gap-3 rounded-3xl border border-brand/20 bg-brand-50/60 p-4 transition-colors hover:bg-brand-50"
            data-tone="brand"
          >
            <span className="relative flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-white shadow-sm" aria-hidden="true">
              <UtensilsCrossed className="size-5" />
            </span>
            <span className="relative min-w-0">
              <span className="block text-base font-bold text-foreground">{t("nav.canteen")}</span>
              <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{t("modules.card.canteenDesc")}</span>
            </span>
          </Link>
          <Link
            href="/modules/print"
            data-testid="home-module-print"
            className="hos-student-status focus-ring flex min-h-20 items-center gap-3 rounded-3xl border border-info/20 bg-info-50/60 p-4 transition-colors hover:bg-info-50"
            data-tone="info"
          >
            <span className="relative flex size-11 shrink-0 items-center justify-center rounded-2xl bg-info text-white shadow-sm" aria-hidden="true">
              <Printer className="size-5" />
            </span>
            <span className="relative min-w-0">
              <span className="block text-base font-bold text-foreground">{t("nav.print")}</span>
              <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{t("modules.card.printDesc")}</span>
            </span>
          </Link>
        </div>
      </section>

      <section aria-labelledby="notices-heading">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id="notices-heading" className="flex items-center gap-1.5 text-base font-semibold text-foreground">
            <Megaphone className="size-4 text-brand" aria-hidden="true" />
            {t("student.home.announcements")}
          </h2>
          <Link
            href="/student/notifications"
            className="focus-ring inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand hover:bg-brand-50"
            data-testid="home-alerts-link"
          >
            <Bell className="size-3.5" aria-hidden="true" /> {t("student.nav.alerts")}
          </Link>
        </div>
        {announcements.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-surface px-4 py-5 text-sm text-muted-foreground">
            {t("student.home.noAnnouncements")}
          </p>
        ) : (
          <ul className="space-y-2" data-testid="home-announcements">
            {announcements.slice(0, 4).map((a) => (
              <li key={a.id} className="rounded-2xl border border-border bg-surface p-3.5">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  {a.pinned ? <Megaphone className="size-3.5 text-warning" aria-hidden="true" /> : null}
                  {a.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{a.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
