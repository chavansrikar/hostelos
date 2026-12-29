"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Pencil, Plus, Search, Users } from "lucide-react";
import { useApp } from "@/components/providers";
import { useWindowParam } from "@/components/hooks";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { SelectField, TextField } from "@/components/ui/form";
import { Alert, EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { studentsDirectory, type StudentRow } from "@/lib/data/queries";
import type { ExitRequestState } from "@/lib/domain/workflow";

const YEARS = [1, 2, 3, 4, 5, 6];

interface StudentFormState {
  id: string | null;
  fullName: string;
  rollNo: string;
  email: string;
  phone: string;
  departmentId: string;
  year: number;
  hostelId: string;
  roomId: string;
  status: "active" | "inactive";
}

function emptyForm(db: NonNullable<ReturnType<typeof useApp>["db"]>): StudentFormState {
  const firstHostel = db.hostels.find((h) => h.status === "active") ?? db.hostels[0];
  return {
    id: null,
    fullName: "",
    rollNo: "",
    email: "",
    phone: "",
    departmentId: db.departments[0]?.id ?? "",
    year: 1,
    hostelId: firstHostel?.id ?? "",
    roomId: "",
    status: "active",
  };
}

function rowToForm(row: StudentRow): StudentFormState {
  return {
    id: row.student.id,
    fullName: row.profile?.fullName ?? "",
    rollNo: row.student.rollNo,
    email: row.profile?.email ?? "",
    phone: row.profile?.phone ?? "",
    departmentId: row.student.departmentId,
    year: row.student.year,
    hostelId: row.student.hostelId,
    roomId: row.student.roomId ?? "",
    status: row.student.status,
  };
}

export default function OwnerStudentsPage() {
  const { db, t, perform } = useApp();
  const noRoomParam = useWindowParam("filter");
  const [query, setQuery] = useState("");
  const [hostelId, setHostelId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [year, setYear] = useState("");
  const [status, setStatus] = useState("");
  const [noRoomDraft, setNoRoomDraft] = useState<boolean | null>(null);
  const [form, setForm] = useState<StudentFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  if (!db) return null;
  const noRoomOnly = noRoomDraft ?? noRoomParam === "no-room";
  const setNoRoomOnly = setNoRoomDraft;

  const rows = studentsDirectory(db, {
    query,
    hostelId: hostelId || undefined,
    departmentId: departmentId || undefined,
    year: year ? Number(year) : undefined,
    status: (status || undefined) as "active" | "inactive" | undefined,
    noRoom: noRoomOnly || undefined,
  });

  const roomsForHostel = form ? db.rooms.filter((r) => r.hostelId === form.hostelId) : [];
  const hasFilters = !!(query || hostelId || departmentId || year || status || noRoomOnly);

  const clearFilters = () => {
    setQuery("");
    setHostelId("");
    setDepartmentId("");
    setYear("");
    setStatus("");
    setNoRoomOnly(false);
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setFormError(null);
    if (form.id) {
      const result = perform(
        {
          type: "admin.updateStudent",
          studentId: form.id,
          patch: {
            fullName: form.fullName.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            departmentId: form.departmentId,
            year: form.year,
            hostelId: form.hostelId,
            roomId: form.roomId || null,
            status: form.status,
          },
        },
        { success: t("owner.students.updated"), suppressError: true },
      );
      if (result.ok) setForm(null);
      else setFormError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    } else {
      const result = perform(
        {
          type: "admin.createStudent",
          input: {
            fullName: form.fullName.trim(),
            rollNo: form.rollNo.trim(),
            departmentId: form.departmentId,
            year: form.year,
            hostelId: form.hostelId,
            roomId: form.roomId || null,
            email: form.email.trim() || undefined,
          },
        },
        { success: t("owner.students.created"), suppressError: true },
      );
      if (result.ok) setForm(null);
      else setFormError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    }
  };

  return (
    <div className="space-y-4" data-testid="owner-students-page">
      <PageHeader
        title={t("owner.students.title")}
        description={t("owner.students.subtitle")}
        actions={
          <Button
            type="button"
            variant="primary"
            size="md"
            data-testid="students-add"
            onClick={() => {
              setForm(emptyForm(db));
              setFormError(null);
            }}
          >
            <Plus aria-hidden="true" /> {t("owner.students.add")}
          </Button>
        }
      />

      <div className="rounded-2xl border border-border bg-surface p-3 shadow-card">
        <div className="grid gap-2.5 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("owner.students.search")}
              aria-label={t("owner.students.search")}
              data-testid="students-search"
              className="focus-ring h-11 w-full rounded-xl border border-border-strong bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/70"
            />
          </div>
          <select
            aria-label={t("common.hostel")}
            data-testid="students-filter-hostel"
            value={hostelId}
            onChange={(e) => setHostelId(e.target.value)}
            className="focus-ring h-11 rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground lg:col-span-2"
          >
            <option value="">{t("owner.students.allHostels")}</option>
            {db.hostels.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
          <select
            aria-label={t("common.department")}
            data-testid="students-filter-department"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="focus-ring h-11 rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground lg:col-span-2"
          >
            <option value="">{t("owner.students.allDepartments")}</option>
            {db.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            aria-label={t("common.year")}
            data-testid="students-filter-year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="focus-ring h-11 rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground lg:col-span-1"
          >
            <option value="">{t("owner.students.allYears")}</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            aria-label={t("common.status")}
            data-testid="students-filter-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="focus-ring h-11 rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground lg:col-span-2"
          >
            <option value="">{t("owner.students.allStatuses")}</option>
            <option value="active">{t("common.active")}</option>
            <option value="inactive">{t("common.inactive")}</option>
          </select>
          <div className="flex items-center justify-between gap-2 lg:col-span-1 lg:justify-end">
            {hasFilters ? (
              <Button type="button" variant="ghost" size="sm" data-testid="students-clear-filters" onClick={clearFilters}>
                {t("common.clear")}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={noRoomOnly}
              onChange={(e) => setNoRoomOnly(e.target.checked)}
              data-testid="students-filter-no-room"
              className="size-4 accent-[var(--color-brand)]"
            />
            {t("owner.students.noRoom")}
          </label>
          <p className="text-sm text-muted-foreground" data-testid="students-count">
            {rows.length} / {db.students.length}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Users} title={t("owner.students.empty")} />
      ) : (
        <TableWrap label={t("owner.students.title")}>
          <Table>
            <THead>
              <TR>
                <TH>{t("common.student")}</TH>
                <TH>{t("common.rollNo")}</TH>
                <TH>{t("common.hostel")}</TH>
                <TH>{t("common.room")}</TH>
                <TH>{t("common.department")}</TH>
                <TH>{t("common.status")}</TH>
                <TH className="text-right">{t("common.actions")}</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((row) => (
                <TR key={row.student.id} data-testid={`student-row-${row.student.id}`}>
                  <TD>
                    <p className="font-semibold text-foreground">{row.profile?.fullName ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">{row.profile?.email ?? "—"}</p>
                  </TD>
                  <TD className="whitespace-nowrap">{row.student.rollNo}</TD>
                  <TD>{row.hostel?.name ?? "—"}</TD>
                  <TD className="whitespace-nowrap">{row.room?.number ?? <span className="text-muted-foreground">{t("common.unassigned")}</span>}</TD>
                  <TD>
                    {row.departmentName} · {t("owner.students.yearLabel", { year: row.student.year })}
                  </TD>
                  <TD>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={row.student.status === "active" ? "success" : "neutral"}>
                        {row.student.status === "active" ? t("common.active") : t("common.inactive")}
                      </Badge>
                      {row.currentState ? <StatusBadge state={row.currentState as ExitRequestState} short /> : null}
                    </div>
                  </TD>
                  <TD>
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        data-testid={`student-edit-${row.student.id}`}
                        onClick={() => {
                          setForm(rowToForm(row));
                          setFormError(null);
                        }}
                      >
                        <Pencil aria-hidden="true" /> {t("common.edit")}
                      </Button>
                      <Button asChild variant="secondary" size="sm">
                        <Link href={`/owner/students/${row.student.id}`} data-testid={`student-view-${row.student.id}`}>
                          {t("common.view")}
                        </Link>
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}

      <Modal
        open={form !== null}
        onOpenChange={(open) => {
          if (!open) setForm(null);
        }}
        title={form?.id ? t("owner.students.edit") : t("owner.students.add")}
        size="lg"
        testId="student-form-dialog"
        closeLabel={t("common.close")}
      >
        {form ? (
          <form className="space-y-4" onSubmit={save} noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="student-fullName"
                label={t("owner.students.fullName")}
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                maxLength={100}
                data-testid="student-fullName"
              />
              <TextField
                id="student-rollNo"
                label={t("common.rollNo")}
                required
                value={form.rollNo}
                onChange={(e) => setForm({ ...form, rollNo: e.target.value.toUpperCase() })}
                disabled={form.id !== null}
                hint={form.id ? t("owner.students.rollFixed") : undefined}
                maxLength={30}
                data-testid="student-rollNo"
              />
              <TextField
                id="student-email"
                type="email"
                label={form.id ? t("common.email") : t("owner.students.emailOptional")}
                required={form.id !== null}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                maxLength={200}
                data-testid="student-email"
              />
              <TextField
                id="student-phone"
                type="tel"
                label={t("common.phone")}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                disabled={form.id === null}
                hint={form.id === null ? t("owner.students.phoneLater") : undefined}
                maxLength={30}
                data-testid="student-phone"
              />
              <SelectField
                id="student-department"
                label={t("common.department")}
                required
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                data-testid="student-department"
              >
                {db.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </SelectField>
              <SelectField
                id="student-year"
                label={t("common.year")}
                value={String(form.year)}
                onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                data-testid="student-year"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {t("owner.students.yearLabel", { year: y })}
                  </option>
                ))}
              </SelectField>
              <SelectField
                id="student-hostel"
                label={t("common.hostel")}
                required
                value={form.hostelId}
                onChange={(e) => setForm({ ...form, hostelId: e.target.value, roomId: "" })}
                data-testid="student-hostel"
              >
                {db.hostels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                    {h.status === "archived" ? ` (${t("owner.hostels.archived")})` : ""}
                  </option>
                ))}
              </SelectField>
              <SelectField
                id="student-room"
                label={t("common.room")}
                value={form.roomId}
                onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                data-testid="student-room"
              >
                <option value="">{t("owner.students.noRoom")}</option>
                {roomsForHostel.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.number} ({r.capacity})
                  </option>
                ))}
              </SelectField>
              {form.id ? (
                <SelectField
                  id="student-status"
                  label={t("owner.students.accountStatus")}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as "active" | "inactive" })}
                  data-testid="student-status"
                  fieldClassName="sm:col-span-2"
                >
                  <option value="active">{t("common.active")}</option>
                  <option value="inactive">{t("common.inactive")}</option>
                </SelectField>
              ) : null}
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
              <Button type="submit" variant="primary" size="md" data-testid="student-save">
                {form.id ? t("owner.students.save") : t("owner.students.add")}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
