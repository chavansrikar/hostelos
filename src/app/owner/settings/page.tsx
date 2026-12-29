"use client";

import { useState, type FormEvent } from "react";
import { Bell, Building2, CalendarDays, Landmark, Megaphone, Plus, Settings2, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers";
import { ProfilePhotoCard } from "@/components/shared/profile-photo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Alert, PageHeader } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/domain/time";
import type { NotificationRules, Settings } from "@/lib/domain/types";

interface InstitutionForm {
  name: string;
  shortName: string;
  timezone: string;
  academicYear: string;
  address: string;
}

interface PolicyForm {
  graceMinutes: string;
  maxActiveRequests: string;
  emergencyRequiresApproval: boolean;
  retentionDays: string;
  approvalSlaMinutes: string;
  emergencyEscalationMinutes: string;
  returnReminderLeadMinutes: string;
}

function institutionFormFrom(inst: { name: string; shortName: string; timezone: string; academicYear: string; address: string }): InstitutionForm {
  return {
    name: inst.name,
    shortName: inst.shortName,
    timezone: inst.timezone,
    academicYear: inst.academicYear,
    address: inst.address,
  };
}

function policyFormFrom(settings: Settings): PolicyForm {
  return {
    graceMinutes: String(settings.graceMinutes),
    maxActiveRequests: String(settings.maxActiveRequests),
    emergencyRequiresApproval: settings.emergencyRequiresApproval,
    retentionDays: String(settings.retentionDays),
    approvalSlaMinutes: String(settings.approvalSlaMinutes),
    emergencyEscalationMinutes: String(settings.emergencyEscalationMinutes),
    returnReminderLeadMinutes: String(settings.returnReminderLeadMinutes),
  };
}

const RULE_KEYS: { key: keyof NotificationRules; labelKey: "owner.settings.overdueAlerts" | "owner.settings.pendingAlerts" | "owner.settings.emergencyAlerts" | "owner.settings.dailyDigest" }[] = [
  { key: "overdueAlerts", labelKey: "owner.settings.overdueAlerts" },
  { key: "pendingAlerts", labelKey: "owner.settings.pendingAlerts" },
  { key: "emergencyAlerts", labelKey: "owner.settings.emergencyAlerts" },
  { key: "dailyDigest", labelKey: "owner.settings.dailyDigest" },
];

export default function OwnerSettingsPage() {
  const { db, t, lang, perform } = useApp();

  const [instDraft, setInst] = useState<InstitutionForm | null>(null);
  const [policyDraft, setPolicy] = useState<PolicyForm | null>(null);
  const [instError, setInstError] = useState<string | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayError, setHolidayError] = useState<string | null>(null);

  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annHostel, setAnnHostel] = useState("");
  const [annPinned, setAnnPinned] = useState(false);
  const [annError, setAnnError] = useState<string | null>(null);

  if (!db) return null;
  const tz = db.institution.timezone;
  const inst = instDraft ?? institutionFormFrom(db.institution);
  const policy = policyDraft ?? policyFormFrom(db.settings);

  const saveInstitution = (e: FormEvent) => {
    e.preventDefault();
    setInstError(null);
    const res = perform(
      {
        type: "admin.updateInstitution",
        patch: {
          name: inst.name.trim(),
          shortName: inst.shortName.trim(),
          timezone: inst.timezone.trim(),
          academicYear: inst.academicYear.trim(),
          address: inst.address.trim(),
        },
      },
      { success: t("owner.settings.saved"), suppressError: true },
    );
    if (res.ok) setInst(null);
    else setInstError(t(`error.${res.error.code}` as Parameters<typeof t>[0]));
  };

  const savePolicy = (e: FormEvent) => {
    e.preventDefault();
    setPolicyError(null);
    const patch: Partial<Settings> = {
      graceMinutes: Number(policy.graceMinutes),
      maxActiveRequests: Number(policy.maxActiveRequests),
      emergencyRequiresApproval: policy.emergencyRequiresApproval,
      retentionDays: Number(policy.retentionDays),
      approvalSlaMinutes: Number(policy.approvalSlaMinutes),
      emergencyEscalationMinutes: Number(policy.emergencyEscalationMinutes),
      returnReminderLeadMinutes: Number(policy.returnReminderLeadMinutes),
    };
    const res = perform({ type: "admin.updateSettings", patch }, { success: t("owner.settings.saved"), suppressError: true });
    if (res.ok) setPolicy(null);
    else setPolicyError(t(`error.${res.error.code}` as Parameters<typeof t>[0]));
  };

  const updateRule = (key: keyof NotificationRules, value: boolean) => {
    const notificationRules: NotificationRules = { ...db.settings.notificationRules, [key]: value };
    perform(
      { type: "admin.updateSettings", patch: { notificationRules } },
      { success: t("owner.settings.saved"), suppressError: true },
    );
  };

  const addHoliday = (e: FormEvent) => {
    e.preventDefault();
    setHolidayError(null);
    const res = perform(
      { type: "admin.addHoliday", name: holidayName.trim(), date: holidayDate },
      { success: t("owner.settings.holidayAdded"), suppressError: true },
    );
    if (res.ok) {
      setHolidayName("");
      setHolidayDate("");
    } else {
      setHolidayError(t(`error.${res.error.code}` as Parameters<typeof t>[0]));
    }
  };

  const removeHoliday = (holidayId: string) => {
    perform({ type: "admin.removeHoliday", holidayId }, { success: t("owner.settings.holidayRemoved") });
  };

  const postAnnouncement = (e: FormEvent) => {
    e.preventDefault();
    setAnnError(null);
    const res = perform(
      {
        type: "admin.announce",
        title: annTitle.trim(),
        body: annBody.trim(),
        hostelId: annHostel || null,
        pinned: annPinned,
      },
      { success: t("owner.settings.announcePosted"), suppressError: true },
    );
    if (res.ok) {
      setAnnTitle("");
      setAnnBody("");
      setAnnHostel("");
      setAnnPinned(false);
    } else {
      setAnnError(t(`error.${res.error.code}` as Parameters<typeof t>[0]));
    }
  };

  const holidays = [...db.holidays].sort((a, b) => a.date.localeCompare(b.date));
  const announcements = [...db.announcements].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-6" data-testid="owner-settings-page">
      <PageHeader title={t("owner.settings.title")} description={t("owner.settings.subtitle")} />

      <Card>
        <CardContent>
          <ProfilePhotoCard testId="profile-photo" />
        </CardContent>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Landmark className="size-4 text-brand" aria-hidden="true" />
              {t("owner.settings.institution")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={saveInstitution} noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="settings-inst-name"
                  label={t("owner.settings.name")}
                  required
                  value={inst.name}
                  onChange={(e) => setInst({ ...inst, name: e.target.value })}
                  maxLength={150}
                  data-testid="settings-inst-name"
                  fieldClassName="sm:col-span-2"
                />
                <TextField
                  id="settings-inst-shortName"
                  label={t("owner.settings.shortName")}
                  required
                  value={inst.shortName}
                  onChange={(e) => setInst({ ...inst, shortName: e.target.value })}
                  maxLength={20}
                  data-testid="settings-inst-shortName"
                />
                <TextField
                  id="settings-inst-academicYear"
                  label={t("owner.settings.academicYear")}
                  required
                  value={inst.academicYear}
                  onChange={(e) => setInst({ ...inst, academicYear: e.target.value })}
                  maxLength={20}
                  data-testid="settings-inst-academicYear"
                />
                <TextField
                  id="settings-inst-timezone"
                  label={t("owner.settings.timezone")}
                  required
                  value={inst.timezone}
                  onChange={(e) => setInst({ ...inst, timezone: e.target.value })}
                  maxLength={60}
                  hint="IANA timezone, e.g. Asia/Kolkata"
                  data-testid="settings-inst-timezone"
                  fieldClassName="sm:col-span-2"
                />
                <TextAreaField
                  id="settings-inst-address"
                  label={t("owner.settings.address")}
                  value={inst.address}
                  onChange={(e) => setInst({ ...inst, address: e.target.value })}
                  maxLength={300}
                  data-testid="settings-inst-address"
                  fieldClassName="sm:col-span-2"
                />
              </div>
              {instError ? (
                <Alert tone="danger" className="py-2 text-sm">
                  {instError}
                </Alert>
              ) : null}
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="md" data-testid="settings-inst-save">
                  {t("owner.settings.saveInstitution")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings2 className="size-4 text-brand" aria-hidden="true" />
              {t("owner.settings.policy")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={savePolicy} noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="settings-policy-graceMinutes"
                  type="number"
                  min={0}
                  max={240}
                  label={t("owner.settings.grace")}
                  required
                  value={policy.graceMinutes}
                  onChange={(e) => setPolicy({ ...policy, graceMinutes: e.target.value })}
                  data-testid="settings-policy-graceMinutes"
                  fieldClassName="sm:col-span-2"
                />
                <TextField
                  id="settings-policy-maxActiveRequests"
                  type="number"
                  min={1}
                  max={3}
                  label={t("owner.settings.maxActive")}
                  required
                  value={policy.maxActiveRequests}
                  onChange={(e) => setPolicy({ ...policy, maxActiveRequests: e.target.value })}
                  data-testid="settings-policy-maxActiveRequests"
                />
                <TextField
                  id="settings-policy-approvalSlaMinutes"
                  type="number"
                  min={5}
                  max={1440}
                  label={t("owner.settings.sla")}
                  required
                  value={policy.approvalSlaMinutes}
                  onChange={(e) => setPolicy({ ...policy, approvalSlaMinutes: e.target.value })}
                  data-testid="settings-policy-approvalSlaMinutes"
                />
                <TextField
                  id="settings-policy-emergencyEscalationMinutes"
                  type="number"
                  min={1}
                  max={240}
                  label={t("owner.settings.escalation")}
                  required
                  value={policy.emergencyEscalationMinutes}
                  onChange={(e) => setPolicy({ ...policy, emergencyEscalationMinutes: e.target.value })}
                  data-testid="settings-policy-emergencyEscalationMinutes"
                />
                <TextField
                  id="settings-policy-returnReminderLeadMinutes"
                  type="number"
                  min={1}
                  max={240}
                  label={t("owner.settings.reminderLead")}
                  required
                  value={policy.returnReminderLeadMinutes}
                  onChange={(e) => setPolicy({ ...policy, returnReminderLeadMinutes: e.target.value })}
                  data-testid="settings-policy-returnReminderLeadMinutes"
                />
                <TextField
                  id="settings-policy-retentionDays"
                  type="number"
                  min={30}
                  max={3650}
                  label={t("owner.settings.retention")}
                  required
                  value={policy.retentionDays}
                  onChange={(e) => setPolicy({ ...policy, retentionDays: e.target.value })}
                  data-testid="settings-policy-retentionDays"
                  fieldClassName="sm:col-span-2"
                />
              </div>
              <Switch
                id="settings-policy-emergencyRequiresApproval"
                data-testid="settings-policy-emergencyRequiresApproval"
                checked={policy.emergencyRequiresApproval}
                onCheckedChange={(v) => setPolicy({ ...policy, emergencyRequiresApproval: v })}
                label={t("owner.settings.emergencyApproval")}
              />
              <p className="text-xs leading-relaxed text-muted-foreground">{t("owner.settings.retentionNote")}</p>
              {policyError ? (
                <Alert tone="danger" className="py-2 text-sm">
                  {policyError}
                </Alert>
              ) : null}
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="md" data-testid="settings-policy-save">
                  {t("owner.settings.savePolicy")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="size-4 text-brand" aria-hidden="true" />
              {t("owner.settings.notifications")}
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border py-0">
            {RULE_KEYS.map((r) => (
              <Switch
                key={r.key}
                id={`settings-rule-${r.key}`}
                data-testid={`settings-rule-${r.key}`}
                checked={db.settings.notificationRules[r.key]}
                onCheckedChange={(v) => updateRule(r.key, v)}
                label={t(r.labelKey)}
              />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="size-4 text-brand" aria-hidden="true" />
              {t("owner.settings.departments")}
            </CardTitle>
            <CardDescription>{t("owner.interfaceNote")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border rounded-xl border border-border" data-testid="settings-departments">
              {db.departments.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                  <span className="font-medium text-foreground">{d.name}</span>
                  <Badge tone="neutral">{d.code}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="size-4 text-brand" aria-hidden="true" />
              {t("owner.settings.holidays")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="flex flex-wrap items-end gap-2" onSubmit={addHoliday} noValidate>
              <TextField
                id="holiday-name"
                label={t("owner.settings.holidayName")}
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                maxLength={120}
                fieldClassName="min-w-44 flex-1"
                data-testid="holiday-name"
              />
              <TextField
                id="holiday-date"
                type="date"
                label={t("owner.settings.holidayDate")}
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
                fieldClassName="w-40"
                data-testid="holiday-date"
              />
              <Button type="submit" variant="primary" size="md" data-testid="holiday-add">
                <Plus aria-hidden="true" /> {t("owner.settings.addHoliday")}
              </Button>
            </form>
            {holidayError ? (
              <Alert tone="danger" className="py-2 text-sm">
                {holidayError}
              </Alert>
            ) : null}
            {holidays.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("owner.settings.noHolidays")}</p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border" data-testid="holidays-list">
                {holidays.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm" data-testid={`holiday-row-${h.id}`}>
                    <span>
                      <span className="font-medium text-foreground">{h.name}</span>{" "}
                      <span className="text-xs text-muted-foreground">{h.date}</span>
                    </span>
                    <Button
                      type="button"
                      variant="ghostDanger"
                      size="sm"
                      data-testid={`holiday-remove-${h.id}`}
                      onClick={() => removeHoliday(h.id)}
                    >
                      <Trash2 aria-hidden="true" /> {t("owner.settings.remove")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="size-4 text-brand" aria-hidden="true" />
              {t("owner.settings.announcements")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5 lg:grid-cols-2">
            <form className="space-y-3" onSubmit={postAnnouncement} noValidate>
              <p className="text-sm font-semibold text-foreground">{t("owner.settings.newAnnouncement")}</p>
              <TextField
                id="announce-title"
                label={t("owner.settings.announceTitle")}
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                maxLength={120}
                data-testid="announce-title"
              />
              <TextAreaField
                id="announce-body"
                label={t("owner.settings.announceBody")}
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                maxLength={2000}
                data-testid="announce-body"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField
                  id="announce-hostel"
                  label={t("owner.settings.announceHostel")}
                  value={annHostel}
                  onChange={(e) => setAnnHostel(e.target.value)}
                  data-testid="announce-hostel"
                >
                  <option value="">{t("owner.settings.allHostels")}</option>
                  {db.hostels.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </SelectField>
                <div className="flex items-center">
                  <Switch
                    id="announce-pin"
                    data-testid="announce-pin"
                    checked={annPinned}
                    onCheckedChange={setAnnPinned}
                    label={t("owner.settings.pin")}
                  />
                </div>
              </div>
              {annError ? (
                <Alert tone="danger" className="py-2 text-sm">
                  {annError}
                </Alert>
              ) : null}
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="md" data-testid="announce-post">
                  <Plus aria-hidden="true" /> {t("owner.settings.newAnnouncement")}
                </Button>
              </div>
            </form>

            <div>
              <p className="mb-2 text-sm font-semibold text-foreground">{t("owner.settings.announcements")}</p>
              {announcements.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("owner.settings.noAnnouncements")}</p>
              ) : (
                <ul className="space-y-2" data-testid="announcements-list">
                  {announcements.map((a) => {
                    const author = db.profiles.find((p) => p.id === a.createdBy);
                    const hostel = a.hostelId ? db.hostels.find((h) => h.id === a.hostelId) : null;
                    return (
                      <li key={a.id} className="rounded-2xl border border-border bg-surface-2/40 px-4 py-3" data-testid={`announcement-row-${a.id}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-foreground">{a.title}</p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {a.pinned ? <Badge tone="warning">{t("owner.settings.pin")}</Badge> : null}
                            <Badge tone="neutral">{hostel ? hostel.name : t("owner.settings.allHostels")}</Badge>
                          </div>
                        </div>
                        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{a.body}</p>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {author?.fullName ?? "—"} · {formatDateTime(a.createdAt, tz, lang)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
