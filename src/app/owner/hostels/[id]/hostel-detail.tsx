"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BedDouble, Building2, DoorOpen, LocateFixed, ShieldCheck, Users } from "lucide-react";
import { useApp } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/form";
import { Alert, EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import type { Hostel, ManualVerificationPolicy } from "@/lib/domain/types";
import { DEFAULT_ACCURACY_THRESHOLD_M, DEFAULT_FRESHNESS_THRESHOLD_S, DEFAULT_GEOFENCE_RADIUS_M, geofenceConfigOf } from "@/lib/domain/geofence";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { getHostelSummaries } from "@/lib/domain/analytics";
import { hostelDetail } from "@/lib/data/queries";
import { useNow } from "@/components/hooks";

export default function HostelDetailClient({ hostelId }: { hostelId: string }) {
  const { db, t } = useApp();
  const now = useNow(60_000);
  if (!db) return null;
  const detail = hostelDetail(db, hostelId);
  const back = (
    <Button asChild variant="ghost" size="md">
      <Link href="/owner/hostels" data-testid="hostel-detail-back">
        <ArrowLeft aria-hidden="true" /> {t("owner.hostels.title")}
      </Link>
    </Button>
  );

  if (!detail) {
    return (
      <div className="space-y-4" data-testid="owner-hostel-detail">
        <div className="-mb-2">{back}</div>
        <EmptyState icon={Building2} title={t("error.NOT_FOUND")} />
      </div>
    );
  }

  const h = detail.hostel;
  const campus = db.campuses.find((c) => c.id === h.campusId);
  const summary = getHostelSummaries(db, now).find((s) => s.hostelId === h.id);
  const occRooms = new Set(
    db.students.filter((s) => s.status === "active" && s.hostelId === h.id && s.roomId).map((s) => s.roomId),
  ).size;

  return (
    <div className="space-y-5" data-testid="owner-hostel-detail">
      <div className="-mb-2">{back}</div>
      <PageHeader
        title={h.name}
        description={`${h.code} · ${campus?.name ?? "—"}${h.address ? ` · ${h.address}` : ""}`}
        actions={
          <Badge tone={h.status === "active" ? "success" : "neutral"} size="md">
            {h.status === "active" ? t("owner.hostels.active") : t("owner.hostels.archived")}
          </Badge>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label={t("common.students")} value={`${detail.students}/${h.capacity}`} icon={Users} testId="hostel-detail-students" />
        <StatCard label={t("kpi.outside")} value={detail.outside} tone="info" icon={DoorOpen} testId="hostel-detail-outside" />
        <StatCard label={t("kpi.pending")} value={detail.pending} tone="warning" icon={BedDouble} testId="hostel-detail-pending" />
        <StatCard label={t("kpi.overdue")} value={detail.overdue} tone="danger" icon={DoorOpen} testId="hostel-detail-overdue" />
        <StatCard
          label={t("kpi.occupancy")}
          value={`${summary?.occupancyPct ?? 0}%`}
          hint={`${occRooms}/${summary?.rooms ?? 0} ${t("kpi.rooms")}`}
          icon={Building2}
          testId="hostel-detail-occupancy"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
            {t("owner.hostels.wardens")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {detail.wardens.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("owner.hostels.noWardens")}</p>
          ) : (
            <ul className="flex flex-wrap gap-2" data-testid="hostel-detail-wardens">
              {detail.wardens.map((w) => (
                <li
                  key={w.warden.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2/60 px-3 py-1.5 text-sm"
                >
                  <span className="font-semibold text-foreground">{w.name}</span>
                  <span className="text-xs text-muted-foreground">{w.warden.employeeId}</span>
                  <Badge tone={w.warden.status === "active" ? "success" : "neutral"}>
                    {w.warden.status === "active" ? t("common.active") : t("common.inactive")}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <GeofenceCard hostel={h} />

      <section aria-labelledby="hostel-buildings-heading">
        <h2 id="hostel-buildings-heading" className="mb-3 text-lg font-semibold text-foreground">
          {t("owner.hostels.buildings")}
        </h2>
        {detail.buildings.length === 0 ? (
          <EmptyState icon={Building2} title={t("owner.hostels.noRooms")} />
        ) : (
          <div className="space-y-4">
            {detail.buildings.map((b) => (
              <Card key={b.id}>
                <CardHeader>
                  <CardTitle className="text-base">{b.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {b.floors.map((f) => (
                    <div key={f.id}>
                      <h3 className="mb-2 text-sm font-semibold text-foreground">{f.name}</h3>
                      {f.rooms.length === 0 ? (
                        <p className="text-xs text-muted-foreground">{t("owner.hostels.noRooms")}</p>
                      ) : (
                        <TableWrap label={`${b.name} — ${f.name}`}>
                          <Table>
                            <THead>
                              <TR>
                                <TH>{t("common.room")}</TH>
                                <TH>{t("common.status")}</TH>
                                <TH className="text-right">{t("common.students")}</TH>
                                <TH className="text-right">{t("owner.hostels.capacity")}</TH>
                              </TR>
                            </THead>
                            <TBody>
                              {f.rooms.map((r) => (
                                <TR key={r.id} data-testid={`hostel-room-row-${r.id}`}>
                                  <TD className="font-semibold text-foreground">{r.number}</TD>
                                  <TD>
                                    <Badge tone={r.occupied >= r.capacity ? "warning" : "neutral"}>
                                      {r.occupied}/{r.capacity}
                                    </Badge>
                                  </TD>
                                  <TD className="tabular text-right">{r.occupied}</TD>
                                  <TD className="tabular text-right">{r.capacity}</TD>
                                </TR>
                              ))}
                            </TBody>
                          </Table>
                        </TableWrap>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * Per-hostel return geofence configuration (validated by admin.updateHostel).
 * Clearing latitude/longitude disables GPS checks for this hostel and falls
 * back to the legacy confirm flow.
 */
function GeofenceCard({ hostel }: { hostel: Hostel }) {
  const { t, perform } = useApp();
  const config = geofenceConfigOf(hostel);
  const [lat, setLat] = useState(hostel.latitude !== undefined && hostel.latitude !== null ? String(hostel.latitude) : "");
  const [lng, setLng] = useState(hostel.longitude !== undefined && hostel.longitude !== null ? String(hostel.longitude) : "");
  const [radius, setRadius] = useState(String(hostel.geofenceRadiusM ?? DEFAULT_GEOFENCE_RADIUS_M));
  const [accuracy, setAccuracy] = useState(String(hostel.accuracyThresholdM ?? DEFAULT_ACCURACY_THRESHOLD_M));
  const [freshness, setFreshness] = useState(String(hostel.freshnessThresholdS ?? DEFAULT_FRESHNESS_THRESHOLD_S));
  const [policy, setPolicy] = useState<ManualVerificationPolicy>(hostel.manualVerificationPolicy ?? "allow_with_reason");
  const [error, setError] = useState<string | null>(null);

  const parseNum = (value: string): number | null => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  const save = () => {
    setError(null);
    const latNum = parseNum(lat);
    const lngNum = parseNum(lng);
    const radiusNum = parseNum(radius);
    const accuracyNum = parseNum(accuracy);
    const freshnessNum = parseNum(freshness);
    if ((lat.trim() !== "" && latNum === null) || (lng.trim() !== "" && lngNum === null) ||
        (latNum === null) !== (lngNum === null) ||
        radiusNum === null || accuracyNum === null || freshnessNum === null) {
      setError(t("owner.geofence.invalid"));
      return;
    }
    const result = perform(
      {
        type: "admin.updateHostel",
        hostelId: hostel.id,
        patch: {
          latitude: latNum,
          longitude: lngNum,
          geofenceRadiusM: radiusNum,
          accuracyThresholdM: accuracyNum,
          freshnessThresholdS: freshnessNum,
          manualVerificationPolicy: policy,
        },
      },
      { success: t("owner.geofence.saved"), suppressError: true },
    );
    if (!result.ok) {
      setError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    }
  };

  const clear = () => {
    setError(null);
    const result = perform(
      {
        type: "admin.updateHostel",
        hostelId: hostel.id,
        patch: { latitude: null, longitude: null },
      },
      { success: t("owner.geofence.cleared"), suppressError: true },
    );
    if (result.ok) {
      setLat("");
      setLng("");
    } else {
      setError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    }
  };

  return (
    <Card data-testid="geofence-card">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <LocateFixed className="size-4 text-brand" aria-hidden="true" />
            {t("owner.geofence.title")}
          </CardTitle>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("owner.geofence.subtitle")}
          </p>
        </div>
        <Badge tone={config ? "success" : "neutral"} data-testid="geofence-status">
          {config ? t("owner.geofence.configured") : t("owner.geofence.notConfigured")}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            id="geofence-lat"
            label={t("owner.geofence.latitude")}
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            inputMode="decimal"
            placeholder="16.3067"
            data-testid="geofence-lat"
          />
          <TextField
            id="geofence-lng"
            label={t("owner.geofence.longitude")}
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            inputMode="decimal"
            placeholder="80.4365"
            data-testid="geofence-lng"
          />
          <TextField
            id="geofence-radius"
            type="number"
            min={20}
            max={5000}
            label={t("owner.geofence.radius")}
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
            data-testid="geofence-radius"
          />
          <TextField
            id="geofence-accuracy"
            type="number"
            min={10}
            max={2000}
            label={t("owner.geofence.accuracy")}
            value={accuracy}
            onChange={(e) => setAccuracy(e.target.value)}
            data-testid="geofence-accuracy"
          />
          <TextField
            id="geofence-freshness"
            type="number"
            min={30}
            max={3600}
            label={t("owner.geofence.freshness")}
            value={freshness}
            onChange={(e) => setFreshness(e.target.value)}
            data-testid="geofence-freshness"
          />
          <SelectField
            id="geofence-policy"
            label={t("owner.geofence.policy")}
            value={policy}
            onChange={(e) => setPolicy(e.target.value as ManualVerificationPolicy)}
            data-testid="geofence-policy"
          >
            <option value="allow_with_reason">{t("owner.geofence.policyAllow")}</option>
            <option value="gps_only">{t("owner.geofence.policyGpsOnly")}</option>
          </SelectField>
        </div>
        <p className="text-xs text-muted-foreground">{t("owner.geofence.rangeHint")}</p>
        {error ? (
          <Alert tone="danger" className="py-2 text-sm" data-testid="geofence-error">
            {error}
          </Alert>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="primary" size="md" data-testid="geofence-save" onClick={save}>
            {t("owner.geofence.save")}
          </Button>
          <Button type="button" variant="secondary" size="md" data-testid="geofence-clear" onClick={clear}>
            {t("owner.geofence.clear")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
