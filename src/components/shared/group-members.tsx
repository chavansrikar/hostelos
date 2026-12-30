"use client";

import { Users } from "lucide-react";
import { useApp } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import type { RequestParticipant } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

/**
 * Read-only summary of a group exit request's participants. Renders nothing
 * for single-student requests so the standard flow stays uncluttered. The lead
 * is always listed first; fresh names / roll / room come from the snapshot.
 */
export function GroupMembers({
  participants,
  leadStudentId,
  currentStudentId,
  className,
  testId = "group-members",
}: {
  participants: RequestParticipant[] | undefined | null;
  leadStudentId?: string;
  currentStudentId?: string;
  className?: string;
  testId?: string;
}) {
  const { t } = useApp();
  const list = Array.isArray(participants) ? participants : [];
  if (list.length <= 1) return null;

  const leadId = leadStudentId ?? list.find((p) => p.isLead)?.studentId ?? list[0]?.studentId;
  const lead = list.find((p) => p.studentId === leadId) ?? list[0];
  const ordered: RequestParticipant[] = [
    { ...lead, isLead: true },
    ...list.filter((p) => p.studentId !== lead.studentId).map((p) => ({ ...p, isLead: false })),
  ];

  return (
    <div
      data-testid={testId}
      className={cn("rounded-2xl border border-brand/25 bg-brand-50/50 p-3.5", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Users className="size-4 text-brand" aria-hidden="true" />
          {t("group.membersTitle")}
        </p>
        <Badge tone="brand" data-testid={`${testId}-count`}>
          {t("group.badge", { count: ordered.length })}
        </Badge>
      </div>
      <ul className="mt-2 space-y-1.5">
        {ordered.map((p) => (
          <li
            key={p.studentId}
            data-testid={`${testId}-member-${p.studentId}`}
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm"
          >
            <span className="font-semibold text-foreground">{p.fullName}</span>
            <Badge tone={p.isLead ? "brand" : "neutral"} data-testid={`${testId}-role-${p.studentId}`}>
              {p.isLead ? t("group.leadBadge") : t("group.companionBadge")}
            </Badge>
            {currentStudentId === p.studentId ? (
              <span className="text-xs font-semibold text-brand">{t("group.you")}</span>
            ) : null}
            <span className="text-xs text-muted-foreground">
              {t("group.meta", { rollNo: p.rollNo, roomNumber: p.roomNumber || "—" })}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">{t("group.wardenNote")}</p>
    </div>
  );
}
