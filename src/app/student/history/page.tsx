"use client";

import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { ReasonBadge, StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, SegmentedControl } from "@/components/ui/misc";
import { formatSmartDateTime } from "@/lib/domain/time";
import { resolveParticipants } from "@/lib/domain/group";
import { isTerminalState } from "@/lib/domain/workflow";
import { requestsOfStudent, studentByProfileId } from "@/lib/data/queries";
import { useState } from "react";

export default function StudentHistoryPage() {
  const { db, profile, t, lang } = useApp();
  const now = useNow();
  const [tab, setTab] = useState<"active" | "closed">("active");
  if (!db || !profile) return null;
  const student = studentByProfileId(db, profile.id);
  if (!student) return null;
  const all = requestsOfStudent(db, student.id);
  const active = all.filter((r) => !isTerminalState(r.state));
  const closed = all.filter((r) => isTerminalState(r.state));
  const list = tab === "active" ? active : closed;
  const tz = db.institution.timezone;

  return (
    <div className="space-y-4" data-testid="student-history-page">
      <PageHeader title={t("student.history.title")} description={t("student.history.subtitle")} />
      <SegmentedControl<"active" | "closed">
        ariaLabel={t("student.history.title")}
        value={tab}
        onChange={setTab}
        options={[
          { value: "active", label: `${t("student.history.active")} (${active.length})`, testId: "history-tab-active" },
          { value: "closed", label: `${t("student.history.closed")} (${closed.length})`, testId: "history-tab-closed" },
        ]}
      />
      {list.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={t("student.history.empty")}
          action={
            <Link
              href="/student/new"
              className="focus-ring inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white"
            >
              {t("student.home.requestExit")}
            </Link>
          }
        />
      ) : (
        <ul className="space-y-2.5">
          {list.map((r) => {
            const participantCount = resolveParticipants(db, r).length;
            const isCompanion = r.studentId !== student.id;
            return (
              <li key={r.id}>
                <Link
                  href={`/student/requests/${r.id}`}
                  data-testid={`history-item-${r.id}`}
                  className="focus-ring flex items-start justify-between gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-brand/40 hover:bg-brand-50/30"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-bold text-foreground">{r.destination || t("stateShort.DRAFT")}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {t("common.expectedReturn")}: {formatSmartDateTime(r.expectedReturnAt, now, tz, lang)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusBadge state={r.state} short />
                      <ReasonBadge category={r.reasonCategory} />
                      {participantCount > 1 ? (
                        <Badge tone="brand" data-testid={`history-group-badge-${r.id}`}>
                          {t("group.badge", { count: participantCount })}
                        </Badge>
                      ) : null}
                      {isCompanion ? (
                        <Badge tone="neutral" data-testid={`history-companion-badge-${r.id}`}>
                          {t("group.companionBadge")}
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                  <ArrowRight className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
