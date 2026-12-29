"use client";

import Link from "next/link";
import {
  Bell,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  DoorOpen,
  FileText,
  LogOut,
  ShieldAlert,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { AdvancedGate } from "@/components/shared/redirect";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, StatCard } from "@/components/ui/misc";
import { computeOverview, getHostelSummaries } from "@/lib/domain/analytics";
import { openEmergencyCount, wardenByProfileId } from "@/lib/data/queries";

export default function WardenOverviewPage() {
  return (
    <AdvancedGate>
      <WardenOverviewContent />
    </AdvancedGate>
  );
}

function WardenOverviewContent() {
  const { db, profile, t, updatePrefs } = useApp();
  const now = useNow();
  if (!db || !profile) return null;
  const warden = wardenByProfileId(db, profile.id);
  const hostelIds = warden?.hostelIds ?? [];
  const overview = computeOverview(db, now, { hostelIds });
  const openEmergencies = openEmergencyCount(db, hostelIds);
  const summaries = getHostelSummaries(db, now).filter((h) => hostelIds.includes(h.hostelId));

  if (hostelIds.length === 0) {
    return (
      <div data-testid="warden-overview">
        <PageHeader title={t("warden.overview.title")} description={t("warden.overview.subtitle")} />
        <Card className="mt-6">
          <CardContent className="p-6 text-center">
            <Building2 className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 text-base font-semibold text-foreground">{t("warden.overview.noHostels")}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="warden-overview">
      <PageHeader
        title={t("warden.overview.title")}
        description={t("warden.overview.subtitle")}
        actions={
          <>
            <Button asChild variant={openEmergencies > 0 ? "danger" : "secondary"} size="md">
              <Link href="/warden/emergencies" data-testid="warden-emergencies-link">
                <ShieldAlert aria-hidden="true" />
                {t("nav.emergencies")}
                {openEmergencies > 0 ? ` (${openEmergencies})` : ""}
              </Link>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              data-testid="quick-easy-mode"
              onClick={() => updatePrefs({ wardenMode: "easy" })}
            >
              {t("warden.settings.switchEasy")}
            </Button>
          </>
        }
      />

      <section aria-label={t("warden.overview.title")} className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label={t("kpi.outside")} value={overview.outside} tone="info" icon={DoorOpen} testId="kpi-outside" />
        <StatCard label={t("kpi.pending")} value={overview.pending} tone="warning" icon={Clock} testId="kpi-pending" />
        <StatCard label={t("kpi.overdue")} value={overview.overdue} tone="danger" icon={TriangleAlert} testId="kpi-overdue" />
        <StatCard
          label={t("kpi.approvedNotLeft")}
          value={overview.approvedNotLeft}
          tone="brand"
          icon={CheckCircle2}
          testId="kpi-approved-not-left"
        />
        <StatCard
          label={t("kpi.returnPending")}
          value={overview.returnPending}
          tone="violet"
          icon={LogOut}
          testId="kpi-return-pending"
        />
        <StatCard
          label={t("kpi.todayDepartures")}
          value={overview.todayDepartures}
          tone="neutral"
          icon={DoorOpen}
          testId="kpi-departures"
        />
        <StatCard
          label={t("kpi.todayReturns")}
          value={overview.todayReturns}
          tone="success"
          icon={CalendarCheck}
          testId="kpi-returns"
        />
        <StatCard
          label={t("kpi.totalStudents")}
          value={overview.totalStudents}
          tone="neutral"
          icon={Users}
          testId="kpi-students"
        />
        <StatCard
          label={t("kpi.occupancy")}
          value={`${overview.bedOccupancyPct}%`}
          tone="neutral"
          icon={Building2}
          hint={`${overview.occupiedRooms}/${overview.totalRooms} ${t("kpi.rooms")}`}
          testId="kpi-occupancy"
        />
        <StatCard
          label={t("kpi.emergencyPending")}
          value={overview.emergencyPending}
          tone={overview.emergencyPending > 0 ? "danger" : "neutral"}
          icon={TriangleAlert}
          testId="kpi-emergency"
        />
      </section>

      <section aria-labelledby="assigned-hostels-heading">
        <h2 id="assigned-hostels-heading" className="mb-3 text-lg font-semibold text-foreground">
          {t("warden.overview.assigned")}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {summaries.map((h) => (
            <Card key={h.hostelId} data-testid={`hostel-card-${h.hostelId}`}>
              <CardHeader className="flex-row items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="text-base">{h.name}</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {h.code} · {h.students}/{h.capacity} {t("common.students").toLowerCase()} · {h.occupancyPct}%
                  </p>
                </div>
                <Badge tone={h.status === "active" ? "success" : "neutral"}>
                  {h.status === "active" ? t("owner.hostels.active") : t("owner.hostels.archived")}
                </Badge>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-4 gap-2 text-center">
                  {[
                    { label: t("warden.home.outsideNow"), value: h.outside, testId: "outside", cls: "text-info" },
                    { label: t("warden.home.pending"), value: h.pending, testId: "pending", cls: "text-warning" },
                    { label: t("warden.home.late"), value: h.overdue, testId: "overdue", cls: "text-danger" },
                    { label: t("kpi.todayDepartures"), value: h.todayDepartures, testId: "departures", cls: "text-foreground" },
                  ].map((item) => (
                    <div key={item.testId} className="rounded-xl bg-surface-2 px-2 py-2.5" data-testid={`hostel-${item.testId}-${h.hostelId}`}>
                      <dt className="text-[11px] font-medium leading-tight text-muted-foreground">{item.label}</dt>
                      <dd className={`tabular mt-1 text-xl font-bold ${item.cls}`}>{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="quick-actions-heading">
        <h2 id="quick-actions-heading" className="mb-3 text-lg font-semibold text-foreground">
          {t("warden.overview.quickActions")}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: "/warden/requests", label: t("warden.requests.title"), icon: ClipboardList, testId: "quick-requests" },
            { href: "/warden/students", label: t("warden.students.title"), icon: Users, testId: "quick-students" },
            { href: "/warden/emergencies", label: t("warden.emergency.title"), icon: ShieldAlert, testId: "quick-emergencies" },
            { href: "/warden/reports", label: t("warden.reports.title"), icon: FileText, testId: "quick-reports" },
            { href: "/warden/notifications", label: t("warden.notifications.title"), icon: Bell, testId: "quick-notifications" },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                data-testid={action.testId}
                className="focus-ring flex min-h-20 items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-brand/40 hover:bg-brand-50/40"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="text-base font-semibold text-foreground">{action.label}</span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
