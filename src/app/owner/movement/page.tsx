"use client";

import { useState } from "react";
import { Eye, Search, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow, useWindowParam } from "@/components/hooks";
import { MovementEventList } from "@/components/shared/timeline";
import { ReasonBadge, StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form";
import { Alert, EmptyState, PageHeader, SegmentedControl } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import {
  approvedNotExited,
  enrichRequests,
  outsideRequests,
  overdueRequests,
  pendingRequests,
  returnConfirmations,
  type RequestView,
} from "@/lib/data/queries";
import { formatSmartDateTime } from "@/lib/domain/time";
import type { ExitRequestState } from "@/lib/domain/workflow";

type TabKey = "outside" | "pending" | "overdue" | "ready" | "returnPending";

const HISTORY_STATUSES: ExitRequestState[] = [
  "PENDING",
  "NEEDS_CLARIFICATION",
  "APPROVED",
  "EXIT_VERIFIED",
  "OVERDUE",
  "RETURN_PENDING",
  "RETURNED",
  "REJECTED",
  "CANCELLED",
];

export default function OwnerMovementPage() {
  const { db, t, lang } = useApp();
  const now = useNow();
  const filterParam = useWindowParam("filter");
  const [tabOverride, setTab] = useState<TabKey | null>(null);
  const [catOverride, setCat] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const overdueParam = filterParam === "overdue";
  const tab: TabKey = tabOverride ?? (overdueParam ? "overdue" : "outside");
  const cat = catOverride ?? (overdueParam ? "OVERDUE" : "");

  if (!db) return null;
  const tz = db.institution.timezone;

  const lists: Record<TabKey, RequestView[]> = {
    outside: outsideRequests(db),
    pending: pendingRequests(db),
    overdue: overdueRequests(db),
    ready: approvedNotExited(db),
    returnPending: returnConfirmations(db),
  };
  const activeList = lists[tab];

  const allViews = enrichRequests(
    db,
    db.requests.filter((r) => r.state !== "DRAFT"),
  ).sort((a, b) => b.request.updatedAt.localeCompare(a.request.updatedAt));

  const q = query.trim().toLowerCase();
  const rows = allViews
    .filter((v) => !cat || v.request.state === cat)
    .filter((v) => {
      if (!q) return true;
      const r = v.request;
      const members = v.participants.map((p) => `${p.fullName} ${p.rollNo} ${p.roomNumber}`).join(" ");
      return `${v.studentName} ${v.rollNo} ${r.destination} ${v.hostelName} ${v.roomNumber} ${members}`
        .toLowerCase()
        .includes(q);
    });

  const recentEvents = [...db.events]
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 12);

  const tabOptions: { value: TabKey; label: string; testId: string }[] = [
    { value: "outside", label: `${t("owner.movement.outside")} (${lists.outside.length})`, testId: "movement-tab-outside" },
    { value: "pending", label: `${t("owner.movement.pending")} (${lists.pending.length})`, testId: "movement-tab-pending" },
    { value: "overdue", label: `${t("owner.movement.overdue")} (${lists.overdue.length})`, testId: "movement-tab-overdue" },
    { value: "ready", label: `${t("owner.movement.ready")} (${lists.ready.length})`, testId: "movement-tab-ready" },
    {
      value: "returnPending",
      label: `${t("owner.movement.returnPending")} (${lists.returnPending.length})`,
      testId: "movement-tab-returnPending",
    },
  ];

  return (
    <div className="space-y-5" data-testid="owner-movement-page">
      <PageHeader title={t("owner.movement.title")} description={t("owner.movement.subtitle")} />

      <Alert tone="info" icon={ShieldCheck} data-testid="movement-readonly">
        {t("owner.movement.readOnly")}
      </Alert>

      <section aria-labelledby="movement-live-heading" className="space-y-3">
        <h2 id="movement-live-heading" className="text-lg font-semibold text-foreground">
          {t(tab === "outside" ? "kpi.outside" : tab === "pending" ? "kpi.pending" : tab === "overdue" ? "kpi.overdue" : tab === "ready" ? "kpi.approvedNotLeft" : "kpi.returnPending")}
        </h2>
        <div className="overflow-x-auto pb-1">
          <SegmentedControl<TabKey>
            ariaLabel={t("owner.movement.title")}
            value={tab}
            onChange={setTab}
            options={tabOptions}
          />
        </div>
        {activeList.length === 0 ? (
          <EmptyState icon={Eye} title={t("owner.movement.empty")} />
        ) : (
          <TableWrap label={t("owner.movement.title")}>
            <Table>
              <THead>
                <TR>
                  <TH>{t("common.student")}</TH>
                  <TH>{t("common.hostel")}</TH>
                  <TH>{t("common.destination")}</TH>
                  <TH>{t("common.reason")}</TH>
                  <TH>{t("common.expectedReturn")}</TH>
                  <TH>{t("common.status")}</TH>
                </TR>
              </THead>
              <TBody>
                {activeList.map((v) => {
                  const r = v.request;
                  return (
                    <TR key={r.id} data-testid={`movement-row-${r.id}`}>
                      <TD>
                        <p className="font-semibold text-foreground">{v.studentName}</p>
                        <p className="text-xs text-muted-foreground">
                          {v.rollNo} · {v.roomNumber}
                        </p>
                        {v.participants.length > 1 ? (
                          <Badge tone="brand" className="mt-1" data-testid={`movement-group-badge-${r.id}`}>
                            {t("group.badge", { count: v.participants.length })}
                          </Badge>
                        ) : null}
                      </TD>
                      <TD>{v.hostelName}</TD>
                      <TD className="max-w-48">
                        <p className="truncate font-medium text-foreground" title={r.destination}>
                          {r.correctedFields.destination ?? r.destination}
                        </p>
                        {r.isEmergency ? (
                          <Badge tone="danger" className="mt-1 uppercase">
                            {t("warden.goingOut.emergency")}
                          </Badge>
                        ) : null}
                      </TD>
                      <TD>
                        <ReasonBadge category={r.reasonCategory} />
                      </TD>
                      <TD className="whitespace-nowrap">{formatSmartDateTime(r.expectedReturnAt, now, tz, lang)}</TD>
                      <TD>
                        <StatusBadge state={r.state} short />
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </section>

      <section aria-labelledby="movement-history-heading" className="space-y-3">
        <h2 id="movement-history-heading" className="text-lg font-semibold text-foreground">
          {t("owner.movement.history")}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("owner.movement.search")}
              aria-label={t("owner.movement.search")}
              data-testid="movement-search"
              className="pl-9"
            />
          </div>
          <select
            aria-label={t("owner.movement.statusFilter")}
            data-testid="movement-status-filter"
            value={cat}
            onChange={(e) => setCat(e.target.value)}
            className="focus-ring h-11 rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground"
          >
            <option value="">{t("owner.movement.allStatuses")}</option>
            {HISTORY_STATUSES.map((st) => (
              <option key={st} value={st}>
                {t(`state.${st}`)}
              </option>
            ))}
          </select>
          <span className="text-sm text-muted-foreground" data-testid="movement-history-count">
            {rows.length}
          </span>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Eye} title={t("owner.movement.empty")} />
        ) : (
          <TableWrap label={t("owner.movement.history")}>
            <Table>
              <THead>
                <TR>
                  <TH>{t("common.student")}</TH>
                  <TH>{t("common.hostel")}</TH>
                  <TH>{t("common.destination")}</TH>
                  <TH>{t("common.expectedReturn")}</TH>
                  <TH>{t("common.status")}</TH>
                  <TH>{t("common.updated")}</TH>
                </TR>
              </THead>
              <TBody>
                {rows.slice(0, 120).map((v) => {
                  const r = v.request;
                  return (
                    <TR key={r.id} data-testid={`movement-history-row-${r.id}`}>
                      <TD>
                        <p className="font-semibold text-foreground">{v.studentName}</p>
                        <p className="text-xs text-muted-foreground">
                          {v.rollNo} · {v.roomNumber}
                        </p>
                        {v.participants.length > 1 ? (
                          <Badge tone="brand" className="mt-1" data-testid={`movement-history-group-badge-${r.id}`}>
                            {t("group.badge", { count: v.participants.length })}
                          </Badge>
                        ) : null}
                      </TD>
                      <TD>{v.hostelName}</TD>
                      <TD className="max-w-48 truncate">{r.correctedFields.destination ?? r.destination}</TD>
                      <TD className="whitespace-nowrap">{formatSmartDateTime(r.expectedReturnAt, now, tz, lang)}</TD>
                      <TD>
                        <StatusBadge state={r.state} short />
                      </TD>
                      <TD className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatSmartDateTime(r.updatedAt, now, tz, lang)}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </section>

      <section aria-labelledby="movement-events-heading">
        <h2 id="movement-events-heading" className="mb-3 text-lg font-semibold text-foreground">
          {t("owner.movement.events")}
        </h2>
        <MovementEventList events={recentEvents} />
      </section>
    </div>
  );
}
