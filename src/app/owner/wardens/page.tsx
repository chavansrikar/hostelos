"use client";

import { useState, type FormEvent } from "react";
import { GraduationCap, KeyRound, Pencil, Plus, Power, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { ConfirmSheet } from "@/components/shared/confirm-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Alert, EmptyState, PageHeader } from "@/components/ui/misc";
import { wardensWithWorkload, type WardenWorkload } from "@/lib/data/queries";

interface WardenFormState {
  id: string | null;
  fullName: string;
  email: string;
  employeeId: string;
  hostelIds: string[];
  trainingCompleted: boolean;
  /** hostelId → comma-separated floor/block labels */
  responsibilities: Record<string, string>;
}

export default function OwnerWardensPage() {
  const { db, t, perform } = useApp();
  const now = useNow(60_000);
  const [form, setForm] = useState<WardenFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<WardenWorkload | null>(null);
  const [resetTarget, setResetTarget] = useState<WardenWorkload | null>(null);

  if (!db) return null;
  const rows = wardensWithWorkload(db, now);

  const openCreate = () => {
    setForm({ id: null, fullName: "", email: "", employeeId: "", hostelIds: [], trainingCompleted: false, responsibilities: {} });
    setFormError(null);
  };

  const openEdit = (row: WardenWorkload) => {
    setForm({
      id: row.warden.id,
      fullName: row.profile?.fullName ?? "",
      email: row.profile?.email ?? "",
      employeeId: row.warden.employeeId,
      hostelIds: [...row.warden.hostelIds],
      trainingCompleted: row.warden.trainingCompleted,
      responsibilities: Object.fromEntries(
        (row.warden.responsibilities ?? []).map((r) => [r.hostelId, r.floors.join(", ")]),
      ),
    });
    setFormError(null);
  };

  const toggleHostel = (hostelId: string) => {
    if (!form) return;
    setForm({
      ...form,
      hostelIds: form.hostelIds.includes(hostelId)
        ? form.hostelIds.filter((id) => id !== hostelId)
        : [...form.hostelIds, hostelId],
    });
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setFormError(null);
    const responsibilities = Object.entries(form.responsibilities)
      .filter(([hostelId]) => form.hostelIds.includes(hostelId))
      .map(([hostelId, value]) => ({
        hostelId,
        floors: value
          .split(",")
          .map((f) => f.trim())
          .filter(Boolean),
      }))
      .filter((r) => r.floors.length > 0);
    let result;
    if (form.id) {
      result = perform(
        {
          type: "admin.updateWarden",
          wardenId: form.id,
          patch: {
            fullName: form.fullName.trim(),
            ...(form.employeeId.trim() ? { employeeId: form.employeeId.trim() } : {}),
            hostelIds: form.hostelIds,
            trainingCompleted: form.trainingCompleted,
            responsibilities,
          },
        },
        { success: t("owner.wardens.updated"), suppressError: true },
      );
    } else {
      result = perform(
        {
          type: "admin.createWarden",
          input: {
            fullName: form.fullName.trim(),
            email: form.email.trim(),
            ...(form.employeeId.trim() ? { employeeId: form.employeeId.trim() } : {}),
            hostelIds: form.hostelIds,
          },
        },
        { success: t("owner.wardens.created"), suppressError: true },
      );
    }
    if (result.ok) setForm(null);
    else setFormError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
  };

  const confirmToggle = () => {
    if (!toggleTarget) return;
    const nextStatus = toggleTarget.warden.status === "active" ? "inactive" : "active";
    const res = perform(
      { type: "admin.updateWarden", wardenId: toggleTarget.warden.id, patch: { status: nextStatus } },
      { success: t("owner.wardens.updated"), suppressError: true },
    );
    if (res.ok) setToggleTarget(null);
  };

  const confirmReset = () => {
    if (!resetTarget) return;
    const res = perform(
      { type: "admin.resetWardenAccess", wardenId: resetTarget.warden.id },
      { success: t("owner.wardens.resetDone"), suppressError: true },
    );
    if (res.ok) setResetTarget(null);
  };

  return (
    <div className="space-y-5" data-testid="owner-wardens-page">
      <PageHeader
        title={t("owner.wardens.title")}
        description={t("owner.wardens.subtitle")}
        actions={
          <Button type="button" variant="primary" size="md" data-testid="wardens-add" onClick={openCreate}>
            <Plus aria-hidden="true" /> {t("owner.wardens.add")}
          </Button>
        }
      />

      {rows.length === 0 ? (
        <EmptyState icon={ShieldCheck} title={t("owner.wardens.empty")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => {
            const w = row.warden;
            const active = w.status === "active";
            return (
              <Card key={w.id} data-testid={`warden-card-${w.id}`} data-status={w.status}>
                <CardHeader className="flex-row items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base">{row.profile?.fullName ?? "—"}</CardTitle>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {w.employeeId} · {row.profile?.email ?? "—"}
                    </p>
                  </div>
                  <Badge tone={active ? "success" : "neutral"}>
                    {active ? t("common.active") : t("common.inactive")}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone={w.trainingCompleted ? "success" : "warning"}>
                      <GraduationCap className="size-3" aria-hidden="true" />
                      {w.trainingCompleted ? t("owner.wardens.trainingDone") : t("owner.wardens.trainingPending")}
                    </Badge>
                    {row.overdue > 0 ? (
                      <Badge tone="danger">
                        {t("kpi.overdue")}: {row.overdue}
                      </Badge>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("owner.wardens.assigned")}
                    </p>
                    {row.hostelNames.length > 0 ? (
                      <p className="mt-1 text-sm text-foreground">{row.hostelNames.join(", ")}</p>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">{t("owner.wardens.noHostels")}</p>
                    )}
                  </div>
                  <dl className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { label: t("owner.wardens.pendingCount", { count: "" }).trim(), value: row.pending },
                      { label: t("owner.wardens.outsideCount", { count: "" }).trim(), value: row.outside },
                      { label: t("owner.wardens.verifiedTodayCount", { count: "" }).trim(), value: row.verifiedToday },
                    ].map((s, i) => (
                      <div key={i} className="rounded-xl bg-surface-2 px-2 py-2">
                        <dt className="text-[11px] font-medium leading-tight text-muted-foreground">{s.label}</dt>
                        <dd className="tabular mt-0.5 text-lg font-bold text-foreground">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-xs text-muted-foreground" data-testid={`warden-workload-${w.id}`}>
                    {t("owner.wardens.pendingCount", { count: row.pending })} ·{" "}
                    {t("owner.wardens.outsideCount", { count: row.outside })} ·{" "}
                    {t("owner.wardens.verifiedTodayCount", { count: row.verifiedToday })}
                  </p>
                  <div className="rounded-xl border border-border bg-surface-2/50 p-2.5" data-testid={`warden-performance-${w.id}`}>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("owner.wardens.performance")}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-foreground">
                      {t("owner.wardens.workloadLine", {
                        pending: row.pending,
                        unresolved: row.unresolved,
                        avg: row.avgResponseMinutes,
                        decisions: row.decisions30d,
                        emergencies: row.openEmergencies,
                      })}
                    </p>
                  </div>
                  <div data-testid={`warden-floors-${w.id}`}>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("owner.wardens.responsibilities")}
                    </p>
                    {row.floorResponsibilities.length > 0 ? (
                      <ul className="mt-1 space-y-1">
                        {row.floorResponsibilities.map((resp) => (
                          <li key={resp.hostelName} className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-medium text-foreground">{resp.hostelName}:</span>
                            {resp.floors.map((floor) => (
                              <Badge key={floor} tone="info">
                                {floor}
                              </Badge>
                            ))}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-muted-foreground">{t("owner.wardens.floorsNone")}</p>
                    )}
                  </div>
                  {!active ? <p className="text-xs font-medium text-danger">{t("owner.wardens.inactive")}</p> : null}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button type="button" variant="secondary" size="sm" data-testid={`warden-edit-${w.id}`} onClick={() => openEdit(row)}>
                      <Pencil aria-hidden="true" /> {t("common.edit")}
                    </Button>
                    <Button
                      type="button"
                      variant={active ? "ghostDanger" : "secondary"}
                      size="sm"
                      data-testid={`warden-toggle-${w.id}`}
                      onClick={() => setToggleTarget(row)}
                    >
                      <Power aria-hidden="true" /> {active ? t("owner.wardens.deactivate") : t("owner.wardens.activate")}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      data-testid={`warden-reset-${w.id}`}
                      onClick={() => setResetTarget(row)}
                    >
                      <KeyRound aria-hidden="true" /> {t("owner.wardens.reset")}
                    </Button>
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
        title={form?.id ? t("owner.wardens.edit") : t("owner.wardens.add")}
        size="lg"
        testId="warden-form-dialog"
        closeLabel={t("common.close")}
      >
        {form ? (
          <form className="space-y-4" onSubmit={save} noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="warden-name"
                label={t("common.name")}
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                maxLength={100}
                data-testid="warden-name"
              />
              <TextField
                id="warden-employeeId"
                label={t("owner.wardens.employeeId")}
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                hint={form.id ? undefined : t("owner.wardens.employeeIdHint")}
                maxLength={40}
                data-testid="warden-employeeId"
              />
              <TextField
                id="warden-email"
                type="email"
                label={t("common.email")}
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                disabled={form.id !== null}
                hint={form.id ? undefined : t("owner.wardens.emailHint")}
                maxLength={200}
                data-testid="warden-email"
                fieldClassName="sm:col-span-2"
              />
            </div>
            <fieldset className="rounded-xl border border-border p-3">
              <legend className="px-1 text-sm font-semibold text-foreground">{t("owner.wardens.assigned")}</legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {db.hostels.map((h) => (
                  <label
                    key={h.id}
                    className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm text-foreground hover:bg-surface-2"
                  >
                    <input
                      type="checkbox"
                      checked={form.hostelIds.includes(h.id)}
                      onChange={() => toggleHostel(h.id)}
                      data-testid={`warden-hostels-${h.id}`}
                      className="size-4 accent-[var(--color-brand)]"
                    />
                    <span>
                      {h.name}
                      {h.status === "archived" ? ` (${t("owner.hostels.archived")})` : ""}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {form.id ? (
              <fieldset className="rounded-xl border border-border p-3">
                <legend className="px-1 text-sm font-semibold text-foreground">
                  {t("owner.wardens.responsibilities")}
                </legend>
                <p className="mb-2 text-xs leading-relaxed text-muted-foreground">
                  {t("owner.wardens.responsibilitiesHint")}
                </p>
                {form.hostelIds.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t("owner.wardens.noHostels")}</p>
                ) : (
                  <div className="space-y-2.5">
                    {form.hostelIds.map((hostelId) => {
                      const h = db.hostels.find((x) => x.id === hostelId);
                      return (
                        <TextField
                          key={hostelId}
                          id={`warden-floors-${hostelId}`}
                          label={t("owner.wardens.floorsFor", { hostel: h?.name ?? hostelId })}
                          value={form.responsibilities[hostelId] ?? ""}
                          placeholder={t("owner.wardens.floorsPlaceholder")}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              responsibilities: { ...form.responsibilities, [hostelId]: e.target.value },
                            })
                          }
                          maxLength={300}
                          data-testid={`warden-floors-input-${hostelId}`}
                        />
                      );
                    })}
                  </div>
                )}
              </fieldset>
            ) : null}
            {form.id ? (
              <Switch
                id="warden-training"
                data-testid="warden-training"
                checked={form.trainingCompleted}
                onCheckedChange={(v) => setForm({ ...form, trainingCompleted: v })}
                label={t("owner.wardens.training")}
              />
            ) : null}
            {formError ? (
              <Alert tone="danger" className="py-2 text-sm">
                {formError}
              </Alert>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" size="md" onClick={() => setForm(null)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="primary" size="md" data-testid="warden-save">
                {form.id ? t("owner.students.save") : t("owner.wardens.add")}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmSheet
        open={toggleTarget !== null}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
        tone={toggleTarget?.warden.status === "active" ? "danger" : "primary"}
        title={
          toggleTarget?.warden.status === "active" ? t("owner.wardens.deactivate") : t("owner.wardens.activate")
        }
        body={
          toggleTarget && toggleTarget.warden.status === "active"
            ? t("owner.wardens.confirmDeactivate", { name: toggleTarget.profile?.fullName ?? t("role.warden") })
            : toggleTarget
              ? `${toggleTarget.profile?.fullName ?? t("role.warden")} — ${t("owner.wardens.activate")}`
              : undefined
        }
        confirmLabel={
          toggleTarget?.warden.status === "active" ? t("owner.wardens.deactivate") : t("owner.wardens.activate")
        }
        onConfirm={confirmToggle}
      />

      <ConfirmSheet
        open={resetTarget !== null}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
        tone="primary"
        title={t("owner.wardens.reset")}
        body={
          resetTarget
            ? `${resetTarget.profile?.fullName ?? t("role.warden")} — ${t("owner.wardens.resetDone")}`
            : undefined
        }
        confirmLabel={t("owner.wardens.reset")}
        onConfirm={confirmReset}
      />
    </div>
  );
}
