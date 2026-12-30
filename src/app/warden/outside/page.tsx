"use client";

import { useState } from "react";
import { Clock, Search, Users, X } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow, useWindowParam } from "@/components/hooks";
import { EasyGate } from "@/components/shared/redirect";
import { EasyPageHeader } from "@/components/shared/shell";
import { GroupMembers } from "@/components/shared/group-members";
import { ReadAloudButton } from "@/components/shared/read-aloud-button";
import { WardenRequestActions } from "@/components/shared/request-actions";
import { Avatar, EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form";
import { Card, CardContent } from "@/components/ui/card";
import { outsideRequests, wardenByProfileId } from "@/lib/data/queries";
import { formatSmartDateTime } from "@/lib/domain/time";
import { minutesLateLabel, requestSpeech } from "@/lib/ui-helpers";
import { cn } from "@/lib/utils";

export default function OutsidePage() {
  return (
    <EasyGate>
      <OutsideContent />
    </EasyGate>
  );
}

function OutsideContent() {
  const { db, profile, t, lang } = useApp();
  const now = useNow();
  const initialQuery = useWindowParam("q");
  const [queryDraft, setQueryDraft] = useState<string | null>(null);

  if (!db || !profile) return null;
  const query = queryDraft ?? initialQuery;
  const setQuery = setQueryDraft;
  const warden = wardenByProfileId(db, profile.id);
  const hostelIds = warden?.hostelIds ?? [];
  const tz = db.institution.timezone;
  const all = outsideRequests(db, hostelIds);
  const q = query.trim().toLowerCase();
  const list = q
    ? all.filter((v) => {
        const members = v.participants.map((p) => `${p.fullName} ${p.rollNo} ${p.roomNumber}`).join(" ");
        return `${v.studentName} ${v.roomNumber} ${v.rollNo} ${members}`.toLowerCase().includes(q);
      })
    : all;

  return (
    <div>
      <EasyPageHeader title={t("warden.outside.title")} subtitle={t("warden.outside.subtitle", { count: all.length })} />

      <div className="relative mb-5">
        <label htmlFor="outside-search" className="sr-only">
          {t("warden.outside.search")}
        </label>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          id="outside-search"
          data-testid="outside-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("warden.outside.search")}
          className="h-14 rounded-2xl pl-11 pr-11 text-lg"
          autoComplete="off"
        />
        {query ? (
          <button
            type="button"
            aria-label={t("common.clear")}
            onClick={() => setQuery("")}
            className="focus-ring absolute right-2.5 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground hover:bg-surface-2"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {all.length === 0 ? (
        <EmptyState icon={Users} title={t("warden.outside.empty")} />
      ) : list.length === 0 ? (
        <EmptyState icon={Search} title={t("warden.outside.emptySearch")} />
      ) : (
        <div className="space-y-4" data-testid="outside-list">
          {list.map((view) => {
            const r = view.request;
            const late = r.state === "OVERDUE";
            const speech = requestSpeech(view, now, tz, lang, t);
            return (
              <Card
                key={r.id}
                data-testid={`outside-card-${r.id}`}
                className={cn(late && "border-danger/50 bg-danger-50/30")}
                style={late ? { borderLeftWidth: 6, borderLeftColor: "var(--danger)" } : undefined}
              >
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <Avatar name={view.studentName} src={view.profile?.avatarUrl} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-bold leading-tight text-foreground">{view.studentName}</h3>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {t("common.room")} {view.roomNumber} · {view.hostelName}
                      </p>
                    </div>
                    {late ? (
                      <Badge tone="danger" size="md" className="uppercase tracking-wide">
                        {t("warden.outside.overdue")}
                      </Badge>
                    ) : null}
                  </div>
                  <GroupMembers
                    participants={view.participants}
                    leadStudentId={r.studentId}
                    testId={`group-members-${r.id}`}
                  />
                  <div className="grid gap-2 rounded-2xl bg-surface-2/70 p-3.5 text-base sm:grid-cols-2">
                    <div>
                      <p className="text-sm text-muted-foreground">{t("warden.outside.expected")}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-foreground">
                        <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
                        {formatSmartDateTime(r.expectedReturnAt, now, tz, lang)}
                      </p>
                      {late ? <p className="mt-0.5 text-sm font-semibold text-danger">+{minutesLateLabel(r.expectedReturnAt, now, lang)}</p> : null}
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">{t("common.destination")}</p>
                      <p className="mt-0.5 font-semibold leading-snug text-foreground">{r.destination}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
                        <Badge tone="neutral">{t(`reason.${r.reasonCategory}`)}</Badge>
                        {r.academicSubcategory ? (
                          <Badge tone="info" data-testid={`subcategory-${r.id}`}>
                            {t(`subcategory.${r.academicSubcategory}` as Parameters<typeof t>[0])}
                          </Badge>
                        ) : null}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <ReadAloudButton text={speech} size="easy" className="w-full" testId={`read-aloud-${r.id}`} />
                    <WardenRequestActions view={view} easy />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
