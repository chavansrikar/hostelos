"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow, useWindowParam } from "@/components/hooks";
import { AdvancedGate } from "@/components/shared/redirect";
import { GroupMembers } from "@/components/shared/group-members";
import { WardenRequestActions } from "@/components/shared/request-actions";
import { StatusBadge, ReasonBadge } from "@/components/shared/status-badge";
import { MovementEventList, StatusTimeline } from "@/components/shared/timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { EmptyState, PageHeader, SegmentedControl } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import {
  enrichRequest,
  eventsForRequest,
  requestsForProfile,
  wardenByProfileId,
  type RequestView,
} from "@/lib/data/queries";
import { formatSmartDateTime } from "@/lib/domain/time";
import { isTerminalState } from "@/lib/domain/workflow";

type TabKey = "active" | "closed";

export default function WardenRequestsPage() {
  return (
    <AdvancedGate>
      <WardenRequestsContent />
    </AdvancedGate>
  );
}

function WardenRequestsContent() {
  const { db, profile, t, lang } = useApp();
  const now = useNow();
  const openParam = useWindowParam("open");
  const [tab, setTab] = useState<TabKey>("active");
  const [query, setQuery] = useState("");
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [selectedOverride, setSelectedId] = useState<string | null | undefined>(undefined);
  const selectedId = selectedOverride === undefined ? openParam || null : selectedOverride;

  if (!db || !profile) return null;
  const warden = wardenByProfileId(db, profile.id);
  const hostelIds = warden?.hostelIds ?? [];
  const tz = db.institution.timezone;

  const views: RequestView[] = requestsForProfile(db, profile.id)
    .filter((r) => r.state !== "DRAFT")
    .map((r) => enrichRequest(db, r));

  const q = query.trim().toLowerCase();
  const filtered = views
    .filter((v) => (tab === "active" ? !isTerminalState(v.request.state) : isTerminalState(v.request.state)))
    .filter((v) => !emergencyOnly || v.request.isEmergency)
    .filter((v) => {
      if (!q) return true;
      const r = v.request;
      const members = v.participants.map((p) => `${p.fullName} ${p.rollNo} ${p.roomNumber}`).join(" ");
      return `${v.studentName} ${v.rollNo} ${v.roomNumber} ${members} ${r.destination} ${r.reasonText} ${t(`state.${r.state}`)}`
        .toLowerCase()
        .includes(q);
    })
    .sort((a, b) => b.request.updatedAt.localeCompare(a.request.updatedAt));

  const selected = selectedId ? views.find((v) => v.request.id === selectedId) ?? null : null;
  const events = selected ? eventsForRequest(db, selected.request.id) : [];

  const activeCount = views.filter((v) => !isTerminalState(v.request.state)).length;
  const closedCount = views.length - activeCount;

  return (
    <div className="space-y-4" data-testid="warden-requests-page">
      <PageHeader title={t("warden.requests.title")} description={t("warden.requests.subtitle")} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<TabKey>
          ariaLabel={t("warden.requests.title")}
          value={tab}
          onChange={setTab}
          options={[
            { value: "active", label: `${t("warden.requests.active")} (${activeCount})`, testId: "requests-tab-active" },
            { value: "closed", label: `${t("warden.requests.closed")} (${closedCount})`, testId: "requests-tab-closed" },
          ]}
        />
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("warden.requests.search")}
              aria-label={t("warden.requests.search")}
              data-testid="requests-search"
              className="pl-9"
            />
          </div>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-foreground">
            <input
              type="checkbox"
              checked={emergencyOnly}
              onChange={(e) => setEmergencyOnly(e.target.checked)}
              data-testid="requests-emergency-only"
              className="size-4 accent-[var(--color-danger)]"
            />
            {t("warden.requests.emergencyOnly")}
          </label>
        </div>
      </div>

      {hostelIds.length === 0 ? (
        <EmptyState title={t("warden.overview.noHostels")} />
      ) : filtered.length === 0 ? (
        <EmptyState title={t("warden.requests.empty")} />
      ) : (
        <TableWrap label={t("warden.requests.title")}>
          <Table>
            <THead>
              <TR>
                <TH>{t("common.student")}</TH>
                <TH>{t("common.room")}</TH>
                <TH>{t("common.destination")}</TH>
                <TH>{t("common.reason")}</TH>
                <TH>{t("common.expectedReturn")}</TH>
                <TH>{t("common.status")}</TH>
                <TH className="text-right">{t("common.actions")}</TH>
              </TR>
            </THead>
            <TBody>
              {filtered.map((v) => {
                const r = v.request;
                return (
                  <TR key={r.id} data-testid={`request-row-${r.id}`}>
                    <TD>
                      <p className="font-semibold text-foreground">{v.studentName}</p>
                      <p className="text-xs text-muted-foreground">
                        {v.rollNo} · {v.hostelName}
                      </p>
                      {v.participants.length > 1 ? (
                        <Badge tone="brand" className="mt-1" data-testid={`request-group-badge-${r.id}`}>
                          {t("group.badge", { count: v.participants.length })}
                        </Badge>
                      ) : null}
                    </TD>
                    <TD className="whitespace-nowrap">{v.roomNumber}</TD>
                    <TD className="max-w-44">
                      <p className="truncate font-medium text-foreground" title={r.destination}>
                        {r.destination}
                      </p>
                      {r.isEmergency ? (
                        <Badge tone="danger" className="mt-1 uppercase">
                          {t("warden.goingOut.emergency")}
                        </Badge>
                      ) : null}
                    </TD>
                    <TD>
                      <ReasonBadge category={r.reasonCategory} />
                      {r.academicSubcategory ? (
                        <Badge tone="info" className="ml-1.5">
                          {t(`subcategory.${r.academicSubcategory}` as Parameters<typeof t>[0])}
                        </Badge>
                      ) : null}
                    </TD>
                    <TD className="whitespace-nowrap">{formatSmartDateTime(r.expectedReturnAt, now, tz, lang)}</TD>
                    <TD>
                      <StatusBadge state={r.state} short />
                    </TD>
                    <TD className="text-right">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        data-testid={`request-open-${r.id}`}
                        onClick={() => setSelectedId(r.id)}
                      >
                        {t("common.view")}
                      </Button>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </TableWrap>
      )}

      <Modal
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        title={selected ? `${selected.studentName} · ${selected.roomNumber}` : ""}
        description={selected ? `${selected.hostelName} · ${selected.rollNo}` : undefined}
        size="lg"
        testId="request-detail-dialog"
        closeLabel={t("common.close")}
      >
        {selected ? (
          <div className="space-y-5" data-testid={`request-detail-${selected.request.id}`}>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge state={selected.request.state} />
              <ReasonBadge category={selected.request.reasonCategory} />
              {selected.request.academicSubcategory ? (
                <Badge tone="info" data-testid="request-subcategory">
                  {t(`subcategory.${selected.request.academicSubcategory}` as Parameters<typeof t>[0])}
                </Badge>
              ) : null}
              {selected.request.isEmergency ? (
                <Badge tone="danger" className="uppercase">
                  {t("warden.goingOut.emergency")}
                </Badge>
              ) : null}
            </div>

            <GroupMembers
              participants={selected.participants}
              leadStudentId={selected.request.studentId}
              testId="warden-detail-group"
            />

            <dl className="grid gap-x-4 gap-y-3 rounded-2xl bg-surface-2/70 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("common.destination")}</dt>
                <dd className="mt-0.5 font-medium text-foreground">{selected.request.destination}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("common.expectedReturn")}</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {formatSmartDateTime(selected.request.expectedReturnAt, now, tz, lang)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("common.reason")}</dt>
                <dd className="mt-0.5 leading-relaxed text-foreground">{selected.request.reasonText}</dd>
              </div>
              {selected.request.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("common.notes")}</dt>
                  <dd className="mt-0.5 leading-relaxed text-foreground">{selected.request.notes}</dd>
                </div>
              ) : null}
              {selected.request.decisionNote ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("confirm.rejectNote")}</dt>
                  <dd className="mt-0.5 leading-relaxed text-foreground">{selected.request.decisionNote}</dd>
                </div>
              ) : null}
            </dl>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-foreground">{t("student.detail.timeline")}</h3>
              <StatusTimeline request={selected.request} />
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-foreground">{t("student.detail.eventsTitle")}</h3>
              <MovementEventList events={events} />
            </div>

            <WardenRequestActions view={selected} />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
