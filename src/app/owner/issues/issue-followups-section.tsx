"use client";

import { Clock3 } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { Badge } from "@/components/ui/badge";
import { formatSmartDateTime } from "@/lib/domain/time";
import type { IssueFollowup } from "@/lib/issues/types";

/** Read-only list of reporter follow-ups shown inside the owner triage dialog. */
export function IssueFollowupsSection({ followups }: { followups: IssueFollowup[] }) {
  const { t, lang, db } = useApp();
  const now = useNow(60_000);
  const tz = db?.institution.timezone ?? "Asia/Kolkata";

  return (
    <div data-testid="issue-followups">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("issues.followupsTitle")}
        </h3>
        <span className="text-xs font-medium text-muted-foreground" data-testid="issue-followups-count">
          {t("issues.followupsCount", { count: followups.length })}
        </span>
      </div>
      {followups.length === 0 ? (
        <p className="mt-1.5 text-sm text-muted-foreground" data-testid="issue-followups-empty">
          {t("issues.followupsEmpty")}
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {followups.map((followup) => (
            <li
              key={followup.id}
              data-testid="issue-followup-item"
              data-kind={followup.kind}
              className="rounded-2xl border border-border bg-surface p-3.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={followup.kind === "suggestion" ? "brand" : "info"}>
                  {t(
                    followup.kind === "suggestion"
                      ? "issues.followupBadge.suggestion"
                      : "issues.followupBadge.feedback",
                  )}
                </Badge>
                <span className="text-xs font-semibold text-foreground">
                  {followup.authorName ?? t("issues.followupAuthorAnonymous")}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Clock3 className="size-3" aria-hidden="true" />
                  {formatSmartDateTime(followup.createdAt, now, tz, lang)}
                </span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {followup.body}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
