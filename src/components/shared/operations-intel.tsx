"use client";

import { useMemo, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Lightbulb,
  Minus,
  Radar,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState, StatCard } from "@/components/ui/misc";
import {
  ACADEMIC_DAY_END_HOUR,
  ACADEMIC_DAY_START_HOUR,
  buildWatchtowerDigest,
  computeProductivePatterns,
  type PatternInsight,
  type WatchtowerLevel,
} from "@/lib/domain/patterns";
import type { DemoDb } from "@/lib/domain/types";
import { formatDuration } from "@/lib/domain/time";
import {
  hasTranslationKey,
  hostelTypeLabel,
  reasonLabel,
  watchtowerLevelLabel,
  type TFunction,
} from "@/i18n";
import { cn } from "@/lib/utils";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Translates an insight's dynamic params (reason category, weekday name) too. */
function localizeInsight(insight: PatternInsight, t: TFunction): string | null {
  if (!hasTranslationKey(insight.key)) return null;
  const params: Record<string, string | number> = { ...insight.params };
  if (typeof params.reasonKey === "string") {
    params.reasonKey = reasonLabel(params.reasonKey.replace(/^reason\./, ""), t);
  }
  if (typeof params.weekdayKey === "string") {
    params.weekdayKey = hasTranslationKey(params.weekdayKey) ? t(params.weekdayKey) : params.weekdayKey;
  }
  return t(insight.key, params);
}

// ── Productive-time patterns ────────────────────────────────────────────────

export interface PatternsSectionProps {
  db: DemoDb;
  now?: Date;
  /** Look-back window in days (1–180, default 30). */
  days?: number;
  /** Restrict to one hostel; omit for the whole institution. */
  hostelId?: string | null;
  className?: string;
  testId?: string;
}

export function PatternsSection({
  db,
  now,
  days = 30,
  hostelId,
  className,
  testId = "patterns-section",
}: PatternsSectionProps) {
  const { t, lang } = useApp();
  const patterns = useMemo(
    () => computeProductivePatterns(db, { now, days, hostelId }),
    [db, now, days, hostelId],
  );

  const trendNull = patterns.trendPct === null;
  const trendValue = trendNull ? "—" : `${patterns.trendPct! > 0 ? "+" : ""}${patterns.trendPct}%`;
  const TrendIcon = trendNull || patterns.trendPct === 0 ? Minus : patterns.trendPct! > 0 ? TrendingUp : TrendingDown;
  const trendTone: BadgeTone =
    trendNull || patterns.trendPct === 0 ? "neutral" : patterns.trendPct! > 0 ? "success" : "warning";

  const academicHours = patterns.hourly.slice(ACADEMIC_DAY_START_HOUR, ACADEMIC_DAY_END_HOUR);
  const maxDepartures = Math.max(1, ...academicHours.map((h) => h.departures));
  const maxWeekdayTrips = Math.max(1, ...patterns.weekdays.map((w) => w.trips));
  const maxReasonTrips = Math.max(1, ...patterns.topReasons.map((r) => r.trips));
  const insights = patterns.insights
    .map((insight) => localizeInsight(insight, t))
    .filter((text): text is string => Boolean(text));

  return (
    <section
      className={cn("space-y-4", className)}
      data-testid={testId}
      aria-label={t("patterns.title")}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 max-w-3xl">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold leading-snug tracking-tight text-foreground">
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"
              aria-hidden="true"
            >
              <BarChart3 className="size-4" />
            </span>
            <span className="min-w-0">{t("patterns.title")}</span>
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t("patterns.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="brand">{t("patterns.window", { days: patterns.rangeDays })}</Badge>
          <Badge tone="neutral">
            {t("patterns.completedTrips")}: {patterns.completedTrips}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="patterns-stats">
        <StatCard
          variant="compact"
          label={t("patterns.productiveTime")}
          value={formatDuration(patterns.productiveMinutes, lang)}
          icon={Clock}
          tone="brand"
          testId="patterns-kpi-productive-time"
        />
        <StatCard
          variant="compact"
          label={t("patterns.productiveShare")}
          value={`${patterns.productiveSharePct}%`}
          icon={BarChart3}
          tone="info"
          testId="patterns-kpi-share"
        />
        <StatCard
          variant="compact"
          label={t("patterns.completedTrips")}
          value={patterns.completedTrips}
          icon={Activity}
          tone="success"
          testId="patterns-kpi-trips"
        />
        <StatCard
          variant="compact"
          label={t("patterns.trend")}
          value={trendValue}
          hint={trendNull ? t("patterns.noBaseline") : undefined}
          icon={TrendIcon}
          tone={trendTone}
          testId="patterns-kpi-trend"
        />
        <StatCard
          variant="compact"
          label={t("patterns.avgTrip")}
          value={formatDuration(patterns.averageTripMinutes, lang)}
          icon={CalendarDays}
          testId="patterns-kpi-avg-trip"
        />
        <StatCard
          variant="compact"
          label={t("patterns.avgProductive")}
          value={formatDuration(patterns.averageProductiveMinutes, lang)}
          icon={Clock}
          testId="patterns-kpi-avg-productive"
        />
        <StatCard
          variant="compact"
          label={t("patterns.lateReturns")}
          value={patterns.lateReturns}
          hint={`${t("patterns.lateRate")}: ${patterns.lateReturnRatePct}%`}
          icon={TriangleAlert}
          tone={patterns.lateReturns > 0 ? "warning" : "neutral"}
          testId="patterns-kpi-late"
        />
        <StatCard
          variant="compact"
          label={t("patterns.peakWindow")}
          value={
            patterns.peakWindow
              ? `${pad2(patterns.peakWindow.startHour)}:00–${pad2(patterns.peakWindow.endHour)}:00`
              : "—"
          }
          hint={
            patterns.peakWindow
              ? t("patterns.peakWindowValue", {
                  start: `${pad2(patterns.peakWindow.startHour)}:00`,
                  end: `${pad2(patterns.peakWindow.endHour)}:00`,
                  trips: patterns.peakWindow.departures,
                })
              : undefined
          }
          icon={Users}
          tone="violet"
          testId="patterns-kpi-peak-window"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <h3 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
              <Lightbulb className="size-4 text-brand" aria-hidden="true" />
              {t("patterns.title")}
            </h3>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5" data-testid="patterns-insights">
              {insights.map((text, index) => (
                <li key={`${index}-${text}`} className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground">
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand"
                    aria-hidden="true"
                  />
                  <span className="min-w-0">{text}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <h3 className="font-display text-base font-semibold text-foreground">{t("patterns.hourly")}</h3>
          </CardHeader>
          <CardContent>
            {patterns.completedTrips === 0 ? (
              <p className="text-sm text-muted-foreground">{t("patterns.noTrips")}</p>
            ) : (
              <ul className="grid grid-cols-10 gap-1.5" data-testid="patterns-hourly" aria-label={t("patterns.hourly")}>
                {academicHours.map((h) => {
                  const heightPct = h.departures > 0 ? Math.max(8, Math.round((h.departures / maxDepartures) * 100)) : 0;
                  return (
                    <li key={h.hour} className="flex min-w-0 flex-col items-center gap-1">
                      <span className="tabular text-[10px] font-semibold leading-none text-muted-foreground">
                        {h.departures}
                      </span>
                      <span
                        className="flex h-16 w-full items-end justify-center overflow-hidden rounded-md bg-surface-2"
                        aria-hidden="true"
                      >
                        <span
                          className="block w-full rounded-md bg-brand"
                          style={{ height: `${heightPct}%` }}
                        />
                      </span>
                      <span className="tabular text-[10px] leading-none text-muted-foreground">{pad2(h.hour)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <h3 className="font-display text-base font-semibold text-foreground">{t("patterns.weekday")}</h3>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2" data-testid="patterns-weekdays">
              {patterns.weekdays.map((w) => {
                const widthPct = Math.round((w.trips / maxWeekdayTrips) * 100);
                return (
                  <li
                    key={w.weekday}
                    className="grid grid-cols-[minmax(0,5.5rem)_minmax(0,1fr)_2rem] items-center gap-2 text-xs"
                  >
                    <span className="min-w-0 truncate font-medium text-muted-foreground">
                      {t(`patterns.weekday.${w.weekday}` as Parameters<typeof t>[0])}
                    </span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                      <span
                        className="block h-full rounded-full bg-info"
                        style={{ width: `${w.trips > 0 ? Math.max(6, widthPct) : 0}%` }}
                      />
                    </span>
                    <span className="tabular text-right font-semibold text-foreground">{w.trips}</span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <h3 className="font-display text-base font-semibold text-foreground">{t("patterns.topReasons")}</h3>
          </CardHeader>
          <CardContent>
            {patterns.topReasons.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("patterns.noTrips")}</p>
            ) : (
              <ul className="space-y-2" data-testid="patterns-reasons">
                {patterns.topReasons.map((r) => {
                  const widthPct = Math.round((r.trips / maxReasonTrips) * 100);
                  return (
                    <li key={r.category} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="min-w-0 font-medium text-foreground">{reasonLabel(r.category, t)}</span>
                        <span className="tabular shrink-0 text-xs text-muted-foreground">
                          {t("patterns.reasonShare", { trips: r.trips, pct: r.sharePct })}
                        </span>
                      </div>
                      <span className="block h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                        <span
                          className="block h-full rounded-full bg-violet"
                          style={{ width: `${r.trips > 0 ? Math.max(6, widthPct) : 0}%` }}
                        />
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground" data-testid="patterns-disclaimer">
        {t("patterns.disclaimer")}
      </p>
    </section>
  );
}

// ── Hostel watchtower digest ────────────────────────────────────────────────

const LEVEL_TONE: Record<WatchtowerLevel, BadgeTone> = {
  critical: "danger",
  attention: "warning",
  steady: "success",
};

function WatchFact({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] leading-snug text-muted-foreground">{label}</dt>
      <dd className="tabular mt-0.5 text-sm font-semibold leading-snug text-foreground">{value}</dd>
    </div>
  );
}

export interface WatchtowerSectionProps {
  db: DemoDb;
  now?: Date;
  className?: string;
  testId?: string;
}

export function WatchtowerSection({
  db,
  now,
  className,
  testId = "watchtower-section",
}: WatchtowerSectionProps) {
  const { t } = useApp();
  const digest = useMemo(() => buildWatchtowerDigest(db, now ?? new Date()), [db, now]);
  const { totals } = digest;

  return (
    <section
      className={cn("space-y-4", className)}
      data-testid={testId}
      aria-label={t("watchtower.title")}
    >
      <div className="min-w-0 max-w-3xl">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold leading-snug tracking-tight text-foreground">
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"
            aria-hidden="true"
          >
            <Radar className="size-4" />
          </span>
          <span className="min-w-0">{t("watchtower.title")}</span>
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t("watchtower.subtitle")}</p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" data-testid="watchtower-totals">
        <Badge tone="neutral">
          {t("watchtower.hostels")}: {totals.hostels}
        </Badge>
        <Badge tone="danger">
          {t("watchtower.critical")}: {totals.critical}
        </Badge>
        <Badge tone="warning">
          {t("watchtower.attention")}: {totals.attention}
        </Badge>
        <Badge tone="success">
          {t("watchtower.steady")}: {totals.steady}
        </Badge>
        {totals.openEmergencies > 0 ? (
          <Badge tone="danger">
            {t("watchtower.emergencies")}: {totals.openEmergencies}
          </Badge>
        ) : null}
        {totals.overdueReturns > 0 ? (
          <Badge tone="danger">
            {t("watchtower.overdue")}: {totals.overdueReturns}
          </Badge>
        ) : null}
      </div>

      {digest.hostels.length === 0 ? (
        <EmptyState icon={Building2} title={t("watchtower.empty")} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {digest.hostels.map((h) => (
            <Card
              key={h.hostelId}
              className="min-w-0"
              data-testid={`watchtower-${h.hostelCode.toLowerCase()}`}
              data-level={h.level}
            >
              <CardHeader className="gap-2 pb-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-base font-semibold leading-snug text-foreground">{h.hostelName}</h3>
                  <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                    {h.hostelCode} · {hostelTypeLabel(h.hostelType, t)}
                  </p>
                </div>
                <Badge tone={LEVEL_TONE[h.level]}>{watchtowerLevelLabel(h.level, t)}</Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
                  <WatchFact
                    label={t("watchtower.occupancy")}
                    value={t("watchtower.occupancyValue", {
                      occupancy: h.occupancy,
                      capacity: h.capacity,
                      pct: h.occupancyPct,
                    })}
                  />
                  <WatchFact label={t("watchtower.wardens")} value={h.activeWardens} />
                  <WatchFact label={t("watchtower.staff")} value={h.activeStaff} />
                  <WatchFact label={t("watchtower.pending")} value={h.pendingApprovals} />
                  <WatchFact label={t("watchtower.overdue")} value={h.overdueReturns} />
                  <WatchFact label={t("watchtower.returnPending")} value={h.returnPending} />
                  <WatchFact label={t("watchtower.emergencies")} value={h.openEmergencies} />
                  <WatchFact label={t("watchtower.complaints")} value={h.openComplaints} />
                  <WatchFact label={t("watchtower.maintenance")} value={h.openMaintenance} />
                </dl>

                {h.alerts.length === 0 ? (
                  <p className="flex items-center gap-1.5 rounded-xl border border-success/25 bg-success-50 px-2.5 py-2 text-xs font-semibold text-success-700">
                    <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                    {t("watchtower.allClear")}
                  </p>
                ) : (
                  <ul className="space-y-1.5" aria-label={t("watchtower.alertsCount", { count: h.alerts.length })}>
                    {h.alerts.map((alert) => (
                      <li key={alert.key}>
                        <Badge
                          tone={alert.level === "critical" ? "danger" : "warning"}
                          className="max-w-full whitespace-normal py-1.5 text-left text-xs leading-snug"
                        >
                          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                          <span className="min-w-0">
                            {hasTranslationKey(alert.key)
                              ? t(alert.key, { count: alert.count })
                              : alert.key}
                          </span>
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground" data-testid="watchtower-note">
        {t("watchtower.liveNote")}
      </p>
    </section>
  );
}
