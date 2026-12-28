"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Archive, Building2, MapPin, Pencil, Plus, RotateCcw, Users } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { ConfirmSheet } from "@/components/shared/confirm-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { Alert, EmptyState, PageHeader } from "@/components/ui/misc";
import { computeOverview } from "@/lib/domain/analytics";
import type { Hostel, HostelType } from "@/lib/domain/types";

const HOSTEL_TYPES: HostelType[] = ["boys", "girls", "pg", "staff"];

interface HostelFormState {
  id: string | null;
  name: string;
  code: string;
  type: HostelType;
  capacity: string;
  campusId: string;
  address: string;
}

function emptyForm(campusId: string): HostelFormState {
  return { id: null, name: "", code: "", type: "boys", capacity: "100", campusId, address: "" };
}

function formFromHostel(h: Hostel): HostelFormState {
  return {
    id: h.id,
    name: h.name,
    code: h.code,
    type: h.type,
    capacity: String(h.capacity),
    campusId: h.campusId,
    address: h.address,
  };
}

export default function OwnerHostelsPage() {
  const { db, t, perform } = useApp();
  const now = useNow(60_000);
  const [form, setForm] = useState<HostelFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Hostel | null>(null);

  if (!db) return null;
  const campusName = (id: string) => db.campuses.find((c) => c.id === id)?.name ?? "—";
  const overview = computeOverview(db, now);

  const openCreate = () => {
    const defaultCampus = db.campuses[0]?.id ?? "";
    setForm(emptyForm(defaultCampus));
    setFormError(null);
  };

  const openEdit = (h: Hostel) => {
    setForm(formFromHostel(h));
    setFormError(null);
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setFormError(null);
    let result;
    if (form.id) {
      result = perform(
        {
          type: "admin.updateHostel",
          hostelId: form.id,
          patch: {
            name: form.name.trim(),
            code: form.code.trim(),
            type: form.type,
            capacity: Number(form.capacity),
            address: form.address.trim(),
          },
        },
        { success: t("owner.hostels.updated"), suppressError: true },
      );
    } else {
      result = perform(
        {
          type: "admin.createHostel",
          input: {
            name: form.name.trim(),
            code: form.code.trim(),
            type: form.type,
            capacity: Number(form.capacity),
            campusId: form.campusId,
            address: form.address.trim(),
          },
        },
        { success: t("owner.hostels.created"), suppressError: true },
      );
    }
    if (result.ok) {
      setForm(null);
    } else {
      setFormError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    }
  };

  const toggleArchive = () => {
    if (!archiveTarget) return;
    const archiving = archiveTarget.status === "active";
    const res = perform(
      { type: "admin.archiveHostel", hostelId: archiveTarget.id, archived: archiving },
      {
        success: archiving ? t("owner.hostels.archivedDone") : t("owner.hostels.unarchivedDone"),
        suppressError: true,
      },
    );
    if (res.ok) setArchiveTarget(null);
  };

  return (
    <div className="space-y-5" data-testid="owner-hostels-page">
      <PageHeader
        title={t("owner.hostels.title")}
        description={t("owner.hostels.subtitle")}
        actions={
          <Button type="button" variant="primary" size="md" data-testid="hostels-add" onClick={openCreate}>
            <Plus aria-hidden="true" /> {t("owner.hostels.add")}
          </Button>
        }
      />

      <p className="text-sm text-muted-foreground" data-testid="hostels-summary">
        {overview.totalHostels} · {overview.totalStudents} {t("common.students").toLowerCase()} · {overview.occupiedRooms}/
        {overview.totalRooms} {t("kpi.rooms").toLowerCase()} · {overview.bedOccupancyPct}%
      </p>

      {db.hostels.length === 0 ? (
        <EmptyState icon={Building2} title={t("owner.hostels.empty")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {db.hostels.map((h) => {
            const summary = computeOverview(db, now, { hostelIds: [h.id] });
            const wardenNames = db.wardens
              .filter((w) => w.hostelIds.includes(h.id))
              .map((w) => db.profiles.find((p) => p.id === w.profileId)?.fullName ?? "—");
            const rooms = db.rooms.filter((r) => r.hostelId === h.id);
            const occRooms = new Set(
              db.students.filter((s) => s.status === "active" && s.hostelId === h.id && s.roomId).map((s) => s.roomId),
            ).size;
            return (
              <Card key={h.id} data-testid={`hostel-card-${h.id}`} data-status={h.status}>
                <CardHeader className="flex-row items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base">{h.name}</CardTitle>
                    <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                      {h.code} · {t(`owner.hostels.type${h.type.charAt(0).toUpperCase()}${h.type.slice(1)}` as Parameters<typeof t>[0])}
                    </p>
                  </div>
                  <Badge tone={h.status === "active" ? "success" : "neutral"}>
                    {h.status === "active" ? t("owner.hostels.active") : t("owner.hostels.archived")}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <dl className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-surface-2 px-2 py-2">
                      <dt className="text-[11px] font-medium text-muted-foreground">{t("common.students")}</dt>
                      <dd className="tabular mt-0.5 text-lg font-bold text-foreground">
                        {summary.totalStudents}/{h.capacity}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-surface-2 px-2 py-2">
                      <dt className="text-[11px] font-medium text-muted-foreground">{t("kpi.outside")}</dt>
                      <dd className="tabular mt-0.5 text-lg font-bold text-info">{summary.outside}</dd>
                    </div>
                    <div className="rounded-xl bg-surface-2 px-2 py-2">
                      <dt className="text-[11px] font-medium text-muted-foreground">{t("kpi.overdue")}</dt>
                      <dd className="tabular mt-0.5 text-lg font-bold text-danger">{summary.overdue}</dd>
                    </div>
                  </dl>
                  <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {campusName(h.campusId)}
                      {h.address ? ` · ${h.address}` : ""}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Users className="size-3.5 shrink-0" aria-hidden="true" />
                    {wardenNames.length > 0 ? wardenNames.join(", ") : t("owner.hostels.noWardens")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("owner.hostels.capacitySummary", { occupied: occRooms, capacity: h.capacity })} · {rooms.length}{" "}
                    {t("kpi.rooms")}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button asChild variant="secondary" size="sm">
                      <Link href={`/owner/hostels/${h.id}`} data-testid={`hostel-view-${h.id}`}>
                        {t("owner.hostels.viewDetail")}
                      </Link>
                    </Button>
                    <Button type="button" variant="secondary" size="sm" data-testid={`hostel-edit-${h.id}`} onClick={() => openEdit(h)}>
                      <Pencil aria-hidden="true" /> {t("common.edit")}
                    </Button>
                    {h.status === "active" ? (
                      <Button
                        type="button"
                        variant="ghostDanger"
                        size="sm"
                        data-testid={`hostel-archive-${h.id}`}
                        onClick={() => setArchiveTarget(h)}
                      >
                        <Archive aria-hidden="true" /> {t("owner.hostels.archive")}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        data-testid={`hostel-unarchive-${h.id}`}
                        onClick={() => setArchiveTarget(h)}
                      >
                        <RotateCcw aria-hidden="true" /> {t("owner.hostels.unarchive")}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={form !== null}
        onOpenChange={(open) => {
          if (!open) setForm(null);
        }}
        title={form?.id ? t("owner.hostels.edit") : t("owner.hostels.add")}
        size="lg"
        testId="hostel-form-dialog"
        closeLabel={t("common.close")}
      >
        {form ? (
          <form className="space-y-4" onSubmit={save} noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="hostel-name"
                label={t("common.name")}
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                maxLength={100}
                data-testid="hostel-name"
                fieldClassName="sm:col-span-2"
              />
              <TextField
                id="hostel-code"
                label={t("owner.hostels.code")}
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                maxLength={12}
                hint="Letters, numbers and hyphens"
                data-testid="hostel-code"
              />
              <SelectField
                id="hostel-type"
                label={t("owner.hostels.type")}
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as HostelType })}
                data-testid="hostel-type"
              >
                {HOSTEL_TYPES.map((ht) => (
                  <option key={ht} value={ht}>
                    {t(`owner.hostels.type${ht.charAt(0).toUpperCase()}${ht.slice(1)}` as Parameters<typeof t>[0])}
                  </option>
                ))}
              </SelectField>
              <TextField
                id="hostel-capacity"
                type="number"
                min={1}
                max={5000}
                label={t("owner.hostels.capacity")}
                required
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                data-testid="hostel-capacity"
              />
              <SelectField
                id="hostel-campus"
                label={t("owner.hostels.campus")}
                value={form.campusId}
                onChange={(e) => setForm({ ...form, campusId: e.target.value })}
                disabled={form.id !== null}
                hint={form.id ? "Campus cannot be changed after creation." : undefined}
                data-testid="hostel-campus"
              >
                {db.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
              <TextAreaField
                id="hostel-address"
                label={t("owner.hostels.address")}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                maxLength={200}
                data-testid="hostel-address"
                fieldClassName="sm:col-span-2"
              />
            </div>
            {formError ? (
              <Alert tone="danger" className="py-2 text-sm">
                {formError}
              </Alert>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" size="md" onClick={() => setForm(null)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="primary" size="md" data-testid="hostel-save">
                {t("common.save")}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmSheet
        open={archiveTarget !== null}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        tone={archiveTarget?.status === "active" ? "danger" : "primary"}
        title={
          archiveTarget?.status === "active"
            ? t("owner.hostels.archive")
            : t("owner.hostels.unarchive")
        }
        body={
          archiveTarget
            ? archiveTarget.status === "active"
              ? t("owner.hostels.archiveConfirm", { name: archiveTarget.name })
              : t("owner.hostels.unarchiveConfirm", { name: archiveTarget.name })
            : undefined
        }
        confirmLabel={
          archiveTarget?.status === "active"
            ? t("owner.hostels.archive")
            : t("owner.hostels.unarchive")
        }
        onConfirm={toggleArchive}
      />
    </div>
  );
}
