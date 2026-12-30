"use client";

import Link from "next/link";
import {
  Clock,
  DoorOpen,
  LogOut,
  Printer,
  ShieldAlert,
  TriangleAlert,
  UtensilsCrossed,
  Volume2,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { Redirect } from "@/components/shared/redirect";
import { CountBadge } from "@/components/ui/badge";
import {
  approvedNotExited,
  openEmergencyCount,
  overdueRequests,
  outsideRequests,
  pendingRequests,
  returnConfirmations,
  wardenByProfileId,
} from "@/lib/data/queries";
import { cn } from "@/lib/utils";

export default function WardenEasyHome() {
  const { db, profile, prefs, t } = useApp();

  if (prefs.wardenMode !== "easy") return <Redirect to="/warden/overview" />;
  if (!db || !profile) return null;

  const warden = wardenByProfileId(db, profile.id);
  const hostelIds = warden?.hostelIds ?? [];
  const hostels = db.hostels.filter((h) => hostelIds.includes(h.id));
  const pending = pendingRequests(db, hostelIds);
  const ready = approvedNotExited(db, hostelIds);
  const confirmations = returnConfirmations(db, hostelIds);
  const overdue = overdueRequests(db, hostelIds);
  const outside = outsideRequests(db, hostelIds);
  const firstName = profile.fullName.split(" ")[0];
  const comingBackCount = confirmations.length + overdue.length;
  const openEmergencies = openEmergencyCount(db, hostelIds);

  const tiles = [
    {
      href: "/warden/going-out",
      testId: "easy-tile-going-out",
      icon: DoorOpen,
      title: t("warden.home.tileGoingOut"),
      sub: t("warden.home.tileGoingOutSub"),
      count: pending.length + ready.length,
      toneName: "brand",
      tone: "border-brand/25 bg-brand-50/70 hover:border-brand hover:bg-brand-50 text-brand-600",
      iconBg: "bg-brand text-white",
      badgeTone: "brand" as const,
    },
    {
      href: "/warden/coming-back",
      testId: "easy-tile-coming-back",
      icon: LogOut,
      title: t("warden.home.tileComingBack"),
      sub: t("warden.home.tileComingBackSub"),
      count: comingBackCount,
      toneName: "success",
      tone: "border-success/25 bg-success-50/70 hover:border-success hover:bg-success-50 text-success-700",
      iconBg: "bg-success-600 text-white",
      badgeTone: "success" as const,
    },
    {
      href: "/warden/outside",
      testId: "easy-tile-outside",
      icon: Clock,
      title: t("warden.home.tileOutside"),
      sub: t("warden.home.tileOutsideSub"),
      count: outside.length,
      toneName: "info",
      tone: "border-info/25 bg-info-50/70 hover:border-info hover:bg-info-50 text-info",
      iconBg: "bg-info text-white",
      badgeTone: "neutral" as const,
    },
    {
      href: "/warden/emergencies",
      testId: "easy-tile-emergencies",
      icon: ShieldAlert,
      title: t("warden.emergency.tileTitle"),
      sub: t("warden.emergency.tileSub"),
      count: openEmergencies,
      toneName: "danger",
      tone: "border-danger/30 bg-danger-50/70 hover:border-danger hover:bg-danger-50 text-danger",
      iconBg: "bg-danger text-white",
      badgeTone: "danger" as const,
    },
    {
      href: "/warden/assistant",
      testId: "easy-tile-assistant",
      icon: Volume2,
      title: t("warden.home.tileAssistant"),
      sub: t("warden.home.tileAssistantSub"),
      count: null,
      toneName: "violet",
      tone: "border-violet/25 bg-violet-50/70 hover:border-violet hover:bg-violet-50 text-violet",
      iconBg: "bg-violet text-white",
      badgeTone: "neutral" as const,
    },
  ];

  return (
    <div>
      <div className="mb-5 sm:mb-6">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">{t("warden.home.eyebrow")}</p>
        <p className="mt-2 text-sm font-semibold text-muted-foreground">{t("warden.home.welcomeBack")}</p>
        <h1 className="mt-0.5 font-display text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">
          {t("warden.home.greeting", { name: firstName })}
        </h1>
        <p className="mt-1.5 text-lg font-medium text-muted-foreground">{t("warden.home.subtitle")}</p>
        {hostels.length > 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">{hostels.map((h) => h.name).join(" · ")}</p>
        ) : null}
      </div>

      <div
        role="status"
        data-testid="easy-summary"
        className={cn(
          "mb-4 flex items-center gap-3 rounded-2xl border px-4 py-3 text-base font-semibold",
          openEmergencies > 0
            ? "border-danger/40 bg-danger-50 text-danger"
            : pending.length > 0
              ? "border-warning/35 bg-warning-50 text-warning"
              : "border-success/30 bg-success-50 text-success-700",
        )}
      >
        {openEmergencies > 0 || pending.length > 0 ? (
          <TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
        ) : (
          <LogOut className="size-5 shrink-0" aria-hidden="true" />
        )}
        <span>
          {openEmergencies > 0
            ? t("warden.emergency.openCount", { count: openEmergencies })
            : pending.length > 0
              ? t("warden.home.summaryPending", { count: pending.length })
              : t("warden.home.summaryAllClear")}
        </span>
      </div>

      <div className="easy-tile-grid grid grid-cols-2 gap-3 sm:gap-4">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.href}
              href={tile.href}
              data-testid={tile.testId}
              data-tone={tile.toneName}
              className={cn(
                "hos-easy-tile focus-ring group flex min-h-40 flex-col justify-between gap-4 rounded-3xl border-2 p-4 shadow-card sm:min-h-52 sm:p-5",
                tile.tone,
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <span className={cn("flex size-12 items-center justify-center rounded-2xl shadow-sm sm:size-14", tile.iconBg)} aria-hidden="true">
                  <Icon className="size-6 sm:size-7" />
                </span>
                {tile.count !== null ? (
                  <CountBadge count={tile.count} tone={tile.badgeTone} label={String(tile.count)} />
                ) : null}
              </div>
              <div>
                <h2 className="font-display text-lg font-bold leading-tight tracking-tight text-foreground sm:text-2xl">{tile.title}</h2>
                <p className="mt-1 text-sm font-medium leading-snug text-muted-foreground sm:text-base">{tile.sub}</p>
              </div>
            </Link>
          );
        })}
      </div>

      <section className="mt-6" aria-labelledby="warden-modules-heading" data-testid="warden-modules">
        <h2 id="warden-modules-heading" className="mb-2 text-base font-semibold text-muted-foreground">
          {t("nav.modules")}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            href="/modules/canteen"
            data-testid="warden-module-canteen"
            className="focus-ring flex min-h-20 items-center gap-3 rounded-3xl border-2 border-brand/25 bg-brand-50/70 p-4 text-brand-600 transition-colors hover:border-brand hover:bg-brand-50"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand text-white shadow-sm" aria-hidden="true">
              <UtensilsCrossed className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block text-xl font-bold leading-snug text-foreground">{t("nav.canteen")}</span>
              <span className="mt-0.5 block text-sm font-medium leading-snug text-muted-foreground">{t("modules.card.canteenDesc")}</span>
            </span>
          </Link>
          <Link
            href="/modules/print"
            data-testid="warden-module-print"
            className="focus-ring flex min-h-20 items-center gap-3 rounded-3xl border-2 border-info/25 bg-info-50/70 p-4 text-info transition-colors hover:border-info hover:bg-info-50"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-info text-white shadow-sm" aria-hidden="true">
              <Printer className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block text-xl font-bold leading-snug text-foreground">{t("nav.print")}</span>
              <span className="mt-0.5 block text-sm font-medium leading-snug text-muted-foreground">{t("modules.card.printDesc")}</span>
            </span>
          </Link>
        </div>
      </section>

      <section className="mt-6" aria-labelledby="glance-heading">
        <h2 id="glance-heading" className="mb-2 text-base font-semibold text-muted-foreground">
          {t("warden.home.quickStatus")}
        </h2>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="hos-stat rounded-2xl border border-border bg-surface px-3 py-3 text-center shadow-card" data-tone="info">
            <p className="tabular font-display text-2xl font-bold text-foreground sm:text-3xl" data-testid="summary-outside">
              {outside.length}
            </p>
            <p className="mt-1 text-xs font-semibold leading-tight text-muted-foreground sm:text-sm">{t("warden.home.outsideNow")}</p>
          </div>
          <div
            className={cn(
              "hos-stat rounded-2xl border px-3 py-3 text-center shadow-card",
              overdue.length > 0 ? "border-danger/35 bg-danger-50" : "border-border bg-surface",
            )}
            data-tone={overdue.length > 0 ? "danger" : undefined}
          >
            <p className={cn("tabular font-display text-2xl font-bold sm:text-3xl", overdue.length > 0 ? "text-danger" : "text-foreground")} data-testid="summary-late">
              {overdue.length}
            </p>
            <p className="mt-1 text-xs font-semibold leading-tight text-muted-foreground sm:text-sm">{t("warden.home.late")}</p>
          </div>
          <div className="hos-stat rounded-2xl border border-border bg-surface px-3 py-3 text-center shadow-card" data-tone="warning">
            <p className="tabular font-display text-2xl font-bold text-foreground sm:text-3xl" data-testid="summary-pending">
              {pending.length}
            </p>
            <p className="mt-1 text-xs font-semibold leading-tight text-muted-foreground sm:text-sm">{t("warden.home.pending")}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
