"use client";

import { useState, type FormEvent } from "react";
import {
  Building2,
  MapPin,
  Plus,
  ShieldAlert,
  UserCog,
  UserPlus,
  Users,
  UsersRound,
  Wrench,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { PatternsSection, WatchtowerSection } from "@/components/shared/operations-intel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/form";
import { Alert, EmptyState, PageHeader } from "@/components/ui/misc";
import {
  STAFF_ROLES,
  type Hostel,
  type HostelType,
  type StaffRole,
} from "@/lib/domain/types";
import {
  errorMessageKey,
  hostelTypeLabel,
  staffRoleLabel,
} from "@/i18n";
import { isManagerRole } from "@/lib/ui-helpers";

const HOSTEL_TYPES: HostelType[] = ["boys", "girls", "pg", "staff"];

export default function ManagementPage() {
  const { db, profile, t } = useApp();
  const now = useNow(60_000);

  if (!db || !profile) return null;

  if (!isManagerRole(profile.role)) {
    return (
      <div className="space-y-5" data-testid="management-page">
        <PageHeader title={t("management.title")} description={t("management.subtitle")} />
        <div data-testid="management-forbidden">
          <EmptyState
            icon={ShieldAlert}
            title={t("modules.forbiddenTitle")}
            description={t("modules.forbiddenBody")}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8" data-testid="management-page">
      <PageHeader title={t("management.title")} description={t("management.subtitle")} />

      <WatchtowerSection db={db} now={now} />

      <PatternsSection db={db} now={now} />

      <MonitorsSection owner={profile.role === "super_admin"} />

      <HostelsSection />
    </div>
  );
}

// ── Assistant monitors (owner-only create / toggle) ─────────────────────────

function MonitorsSection({ owner }: { owner: boolean }) {
  const { db, t, perform } = useApp();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!db) return null;
  const monitors = db.profiles
    .filter((p) => p.role === "monitor")
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  const createMonitor = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = perform(
      { type: "admin.createMonitor", input: { fullName, email, phone } },
      { success: t("management.monitorCreated"), suppressError: true },
    );
    if (!res.ok) {
      setError(t(errorMessageKey(res.error.code)));
      return;
    }
    setFullName("");
    setEmail("");
    setPhone("");
  };

  const toggleMonitor = (profileId: string, next: "active" | "inactive") => {
    setError(null);
    const res = perform(
      { type: "admin.setMonitorStatus", profileId, status: next },
      { success: t("management.monitorUpdated"), suppressError: true },
    );
    if (!res.ok) setError(t(errorMessageKey(res.error.code)));
  };

  return (
    <section className="min-w-0 space-y-3" data-testid="management-monitors" aria-label={t("management.monitors")}>
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
          <UsersRound className="size-5 text-brand" aria-hidden="true" />
          {t("management.monitors")}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t("management.monitorsHint")}</p>
      </div>

      {!owner ? (
        <Alert tone="info" data-testid="management-owner-only">
          {t("management.ownerOnly")}
        </Alert>
      ) : null}

      {error ? (
        <Alert tone="danger" role="alert" data-testid="monitor-error">
          {error}
        </Alert>
      ) : null}

      {owner ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("management.createMonitor")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createMonitor} className="space-y-3" noValidate>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  id="monitor-name"
                  label={t("management.monitorName")}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={100}
                  required
                  data-testid="monitor-name"
                />
                <TextField
                  id="monitor-email"
                  label={t("management.monitorEmail")}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={200}
                  required
                  data-testid="monitor-email"
                />
                <TextField
                  id="monitor-phone"
                  label={t("management.monitorPhone")}
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={30}
                  data-testid="monitor-phone"
                />
              </div>
              <Button type="submit" variant="primary" size="md" data-testid="monitor-create">
                <Plus aria-hidden="true" /> {t("management.createMonitor")}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {monitors.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface px-4 py-5 text-sm text-muted-foreground">
          {t("management.noMonitors")}
        </p>
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y divide-border">
              {monitors.map((m) => (
                <li
                  key={m.id}
                  data-testid={`monitor-row-${m.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="break-words font-semibold text-foreground">{m.fullName}</span>
                      <Badge tone={m.status === "active" ? "success" : "neutral"}>
                        {m.status === "active" ? t("common.active") : t("common.inactive")}
                      </Badge>
                    </p>
                    <p className="mt-0.5 break-all text-xs text-muted-foreground">{m.email}</p>
                    {m.phone ? <p className="mt-0.5 text-xs text-muted-foreground">{m.phone}</p> : null}
                  </div>
                  {owner ? (
                    <Button
                      type="button"
                      variant={m.status === "active" ? "secondary" : "primary"}
                      size="sm"
                      data-testid={`monitor-toggle-${m.id}`}
                      onClick={() => toggleMonitor(m.id, m.status === "active" ? "inactive" : "active")}
                    >
                      {m.status === "active" ? t("management.deactivate") : t("management.activate")}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </section>
  );
}

// ── Hostels (create + per-hostel warden & staff management) ─────────────────

function HostelsSection() {
  const { t } = useApp();
  return (
    <section className="min-w-0 space-y-4" data-testid="management-hostels" aria-label={t("management.hostels")}>
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
          <Building2 className="size-5 text-brand" aria-hidden="true" />
          {t("management.hostels")}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t("management.hostelsHint")}</p>
      </div>
      <CreateHostelForm />
      <HostelList />
    </section>
  );
}

function CreateHostelForm() {
  const { db, t, perform } = useApp();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [type, setType] = useState<HostelType>("boys");
  const [capacity, setCapacity] = useState("100");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!db) return null;

  const createHostel = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = perform(
      {
        type: "admin.createHostel",
        input: {
          name,
          code: code.toUpperCase(),
          type,
          capacity: Number(capacity),
          address,
          campusId: db.campuses[0]?.id ?? "",
        },
      },
      { success: t("management.hostelCreated"), suppressError: true },
    );
    if (!res.ok) {
      setError(t(errorMessageKey(res.error.code)));
      return;
    }
    setName("");
    setCode("");
    setType("boys");
    setCapacity("100");
    setAddress("");
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Plus className="size-4 text-brand" aria-hidden="true" />
          {t("management.newHostel")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={createHostel} className="space-y-3" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              id="mgmt-hostel-name"
              label={t("management.hostelName")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
              data-testid="mgmt-hostel-name"
            />
            <TextField
              id="mgmt-hostel-code"
              label={t("management.hostelCode")}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={12}
              required
              data-testid="mgmt-hostel-code"
            />
            <SelectField
              id="mgmt-hostel-type"
              label={t("management.hostelType")}
              value={type}
              onChange={(e) => setType(e.target.value as HostelType)}
              data-testid="mgmt-hostel-type"
            >
              {HOSTEL_TYPES.map((ht) => (
                <option key={ht} value={ht}>
                  {hostelTypeLabel(ht, t)}
                </option>
              ))}
            </SelectField>
            <TextField
              id="mgmt-hostel-capacity"
              label={t("management.hostelCapacity")}
              type="number"
              inputMode="numeric"
              min={1}
              max={5000}
              step={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              required
              data-testid="mgmt-hostel-capacity"
            />
            <TextField
              id="mgmt-hostel-address"
              label={t("management.hostelAddress")}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              maxLength={200}
              fieldClassName="sm:col-span-2"
              data-testid="mgmt-hostel-address"
            />
          </div>
          {error ? (
            <Alert tone="danger" role="alert" data-testid="mgmt-hostel-error">
              {error}
            </Alert>
          ) : null}
          <Button type="submit" variant="primary" size="md" data-testid="mgmt-hostel-create">
            <Plus aria-hidden="true" /> {t("management.createHostel")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function HostelList() {
  const { db, t } = useApp();
  if (!db) return null;
  if (db.hostels.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border bg-surface px-4 py-5 text-sm text-muted-foreground">
        {t("management.noHostels")}
      </p>
    );
  }
  return (
    <div className="space-y-4">
      {db.hostels.map((hostel) => (
        <HostelManagementCard key={hostel.id} hostel={hostel} />
      ))}
    </div>
  );
}

function HostelManagementCard({ hostel }: { hostel: Hostel }) {
  const { db, t, perform } = useApp();
  const [error, setError] = useState<string | null>(null);
  const [wardenPick, setWardenPick] = useState("");
  const [genRole, setGenRole] = useState<StaffRole>("caretaker");
  const [staffName, setStaffName] = useState("");
  const [addRole, setAddRole] = useState<StaffRole>("caretaker");
  const [staffEmployee, setStaffEmployee] = useState("");
  const [staffPick, setStaffPick] = useState("");

  if (!db) return null;

  const wardens = db.wardens.filter((w) => w.hostelIds.includes(hostel.id));
  const assignableWardens = db.wardens.filter((w) => {
    if (w.hostelIds.includes(hostel.id) || w.status !== "active") return false;
    const p = db.profiles.find((profile) => profile.id === w.profileId);
    return p?.status === "active";
  });
  const hostelStaff = db.staff
    .filter((s) => s.hostelId === hostel.id)
    .sort((a, b) => a.employeeId.localeCompare(b.employeeId));
  const movableStaff = db.staff
    .filter((s) => s.hostelId !== hostel.id)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  const generateWarden = () => {
    setError(null);
    const res = perform(
      { type: "admin.generateWardens", hostelId: hostel.id },
      { success: t("management.wardenGenerated"), suppressError: true },
    );
    if (!res.ok) setError(t(errorMessageKey(res.error.code)));
  };

  const assignWarden = () => {
    setError(null);
    const warden = db.wardens.find((w) => w.id === wardenPick);
    if (!warden) return;
    const res = perform(
      {
        type: "admin.setWardenHostels",
        wardenId: warden.id,
        hostelIds: Array.from(new Set([...warden.hostelIds, hostel.id])),
      },
      { success: t("management.wardenAssigned"), suppressError: true },
    );
    if (!res.ok) {
      setError(t(errorMessageKey(res.error.code)));
      return;
    }
    setWardenPick("");
  };

  const generateStaff = () => {
    setError(null);
    const res = perform(
      { type: "admin.generateStaff", hostelId: hostel.id, role: genRole },
      { success: t("management.staffGenerated"), suppressError: true },
    );
    if (!res.ok) setError(t(errorMessageKey(res.error.code)));
  };

  const addStaff = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = perform(
      {
        type: "admin.createStaff",
        input: {
          hostelId: hostel.id,
          fullName: staffName,
          role: addRole,
          employeeId: staffEmployee.trim() || undefined,
          phone: "",
        },
      },
      { success: t("management.staffCreated"), suppressError: true },
    );
    if (!res.ok) {
      setError(t(errorMessageKey(res.error.code)));
      return;
    }
    setStaffName("");
    setStaffEmployee("");
  };

  const toggleStaff = (staffId: string, next: "active" | "inactive") => {
    setError(null);
    const res = perform(
      { type: "admin.updateStaff", staffId, patch: { status: next } },
      {
        success: t(next === "active" ? "management.staffActivated" : "management.staffDeactivated"),
        suppressError: true,
      },
    );
    if (!res.ok) setError(t(errorMessageKey(res.error.code)));
  };

  const moveStaff = () => {
    setError(null);
    if (!staffPick) return;
    const res = perform(
      { type: "admin.assignStaff", staffId: staffPick, hostelId: hostel.id },
      { success: t("management.staffAssigned"), suppressError: true },
    );
    if (!res.ok) {
      setError(t(errorMessageKey(res.error.code)));
      return;
    }
    setStaffPick("");
  };

  return (
    <Card data-testid={`mgmt-hostel-${hostel.id}`} className="min-w-0">
      <CardHeader className="gap-2 pb-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="break-words text-base">{hostel.name}</CardTitle>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span className="font-mono">{hostel.code}</span>
              <span aria-hidden="true">·</span>
              <span>{hostelTypeLabel(hostel.type, t)}</span>
              <span aria-hidden="true">·</span>
              <span>{t("management.hostelCapacity")}: {hostel.capacity}</span>
            </p>
          </div>
          <Badge tone={hostel.status === "active" ? "success" : "neutral"}>
            {hostel.status === "active" ? t("common.active") : t("common.inactive")}
          </Badge>
        </div>
        {hostel.address ? (
          <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{hostel.address}</span>
          </p>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-5">
        {error ? (
          <Alert tone="danger" role="alert" data-testid={`mgmt-hostel-error-${hostel.id}`}>
            {error}
          </Alert>
        ) : null}

        {/* Wardens */}
        <section className="min-w-0 space-y-2.5" aria-label={`${t("management.wardens")} — ${hostel.name}`}>
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
            <Users className="size-4 text-brand" aria-hidden="true" />
            {t("management.wardens")}
          </h3>
          <div data-testid={`mgmt-hostel-wardens-${hostel.id}`}>
            {wardens.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("management.noWardens")}</p>
            ) : (
              <ul className="space-y-1.5">
                {wardens.map((w) => {
                  const p = db.profiles.find((profile) => profile.id === w.profileId);
                  return (
                    <li
                      key={w.id}
                      data-testid={`mgmt-warden-${w.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-2/50 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-foreground">
                          {p?.fullName ?? "—"}
                        </p>
                        <p className="break-all text-xs text-muted-foreground">
                          {w.employeeId}
                          {p?.email ? ` · ${p.email}` : ""}
                        </p>
                      </div>
                      <Badge tone={w.status === "active" ? "success" : "neutral"}>
                        {w.status === "active" ? t("common.active") : t("common.inactive")}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid={`generate-warden-${hostel.id}`}
              onClick={generateWarden}
            >
              <UserPlus aria-hidden="true" /> {t("management.generateWarden")}
            </Button>
            <SelectField
              id={`assign-warden-select-${hostel.id}`}
              label={t("management.assignWarden")}
              value={wardenPick}
              onChange={(e) => setWardenPick(e.target.value)}
              fieldClassName="min-w-[12rem] flex-1 basis-48"
              disabled={assignableWardens.length === 0}
              data-testid={`assign-warden-select-${hostel.id}`}
            >
              <option value="">{t("management.selectWarden")}</option>
              {assignableWardens.map((w) => {
                const p = db.profiles.find((profile) => profile.id === w.profileId);
                return (
                  <option key={w.id} value={w.id}>
                    {p?.fullName ?? w.id} ({w.employeeId})
                  </option>
                );
              })}
            </SelectField>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!wardenPick}
              data-testid={`assign-warden-${hostel.id}`}
              onClick={assignWarden}
            >
              {t("management.assign")}
            </Button>
          </div>
          {assignableWardens.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("management.noOtherWardens")}</p>
          ) : null}
        </section>

        {/* Staff */}
        <section className="min-w-0 space-y-2.5" aria-label={`${t("management.staff")} — ${hostel.name}`}>
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
            <Wrench className="size-4 text-brand" aria-hidden="true" />
            {t("management.staff")}
          </h3>
          <div data-testid={`mgmt-hostel-staff-${hostel.id}`}>
            {hostelStaff.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("management.noStaff")}</p>
            ) : (
              <ul className="space-y-1.5">
                {hostelStaff.map((s) => (
                  <li
                    key={s.id}
                    data-testid={`mgmt-staff-${s.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-2/50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-foreground">{s.fullName}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{staffRoleLabel(s.role, t)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{s.employeeId}</span>
                        <Badge tone={s.status === "active" ? "success" : "neutral"}>
                          {s.status === "active" ? t("common.active") : t("common.inactive")}
                        </Badge>
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      data-testid={`staff-toggle-${s.id}`}
                      aria-label={`${
                        s.status === "active" ? t("management.deactivate") : t("management.activate")
                      } — ${s.fullName}`}
                      title={t("management.toggleStaff", { name: s.fullName })}
                      onClick={() => toggleStaff(s.id, s.status === "active" ? "inactive" : "active")}
                    >
                      {s.status === "active" ? t("management.deactivate") : t("management.activate")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Generate staff */}
          <div className="flex flex-wrap items-end gap-2">
            <SelectField
              id={`generate-staff-role-${hostel.id}`}
              label={t("management.staffRole")}
              value={genRole}
              onChange={(e) => setGenRole(e.target.value as StaffRole)}
              fieldClassName="min-w-[10rem] flex-1 basis-40"
              data-testid={`generate-staff-role-${hostel.id}`}
            >
              {STAFF_ROLES.map((role) => (
                <option key={role} value={role}>
                  {staffRoleLabel(role, t)}
                </option>
              ))}
            </SelectField>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid={`generate-staff-${hostel.id}`}
              onClick={generateStaff}
            >
              <UserPlus aria-hidden="true" /> {t("management.generateStaff")}
            </Button>
          </div>

          {/* Add staff */}
          <form onSubmit={addStaff} className="space-y-2.5 rounded-xl border border-dashed border-border p-3" noValidate>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <UserCog className="size-3.5 text-brand" aria-hidden="true" />
              {t("management.addStaff")}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <TextField
                id={`add-staff-name-${hostel.id}`}
                label={t("management.staffName")}
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                maxLength={100}
                required
                data-testid={`add-staff-name-${hostel.id}`}
              />
              <SelectField
                id={`add-staff-role-${hostel.id}`}
                label={t("management.staffRole")}
                value={addRole}
                onChange={(e) => setAddRole(e.target.value as StaffRole)}
                data-testid={`add-staff-role-${hostel.id}`}
              >
                {STAFF_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {staffRoleLabel(role, t)}
                  </option>
                ))}
              </SelectField>
              <TextField
                id={`add-staff-employee-${hostel.id}`}
                label={t("management.employeeId")}
                value={staffEmployee}
                onChange={(e) => setStaffEmployee(e.target.value)}
                maxLength={40}
                data-testid={`add-staff-employee-${hostel.id}`}
              />
            </div>
            <Button type="submit" variant="primary" size="sm" data-testid={`add-staff-${hostel.id}`}>
              <Plus aria-hidden="true" /> {t("management.addStaff")}
            </Button>
          </form>

          {/* Move staff from another hostel */}
          <div className="flex flex-wrap items-end gap-2">
            <SelectField
              id={`assign-staff-select-${hostel.id}`}
              label={t("management.otherStaffHint")}
              value={staffPick}
              onChange={(e) => setStaffPick(e.target.value)}
              fieldClassName="min-w-[12rem] flex-1 basis-48"
              disabled={movableStaff.length === 0}
              data-testid={`assign-staff-select-${hostel.id}`}
            >
              <option value="">{t("management.selectStaff")}</option>
              {movableStaff.map((s) => {
                const from = db.hostels.find((h) => h.id === s.hostelId);
                return (
                  <option key={s.id} value={s.id}>
                    {s.fullName} — {staffRoleLabel(s.role, t)}
                    {from ? ` (${from.code})` : ""}
                  </option>
                );
              })}
            </SelectField>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!staffPick}
              data-testid={`assign-staff-${hostel.id}`}
              onClick={moveStaff}
            >
              {t("management.assignStaff")}
            </Button>
          </div>
          {movableStaff.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("management.noOtherStaff")}</p>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}
