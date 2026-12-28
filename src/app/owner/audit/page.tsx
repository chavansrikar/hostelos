"use client";

import { useMemo, useState } from "react";
import { LogIn, ScrollText, Search, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form";
import { Alert, EmptyState, PageHeader } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDateTime, formatSmartDateTime } from "@/lib/domain/time";

export default function OwnerAuditPage() {
  const { db, t, lang } = useApp();
  const now = useNow(60_000);
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("");

  const actions = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.auditLogs.map((a) => a.action))).sort();
  }, [db]);

  if (!db) return null;
  const tz = db.institution.timezone;
  const sorted = [...db.auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const q = query.trim().toLowerCase();
  const filtered = sorted
    .filter((a) => !action || a.action === action)
    .filter((a) => {
      if (!q) return true;
      return `${a.action} ${a.actorName} ${a.actorRole} ${a.entityType} ${a.entityId} ${a.summary}`
        .toLowerCase()
        .includes(q);
    });
  const logins = sorted.filter((a) => a.action === "auth.sign_in");

  return (
    <div className="space-y-5" data-testid="audit-page">
      <PageHeader title={t("owner.audit.title")} description={t("owner.audit.subtitle")} />

      <Alert tone="info" icon={ShieldCheck} data-testid="audit-append-only">
        {t("owner.audit.appendOnly")}
      </Alert>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("owner.audit.search")}
            aria-label={t("owner.audit.search")}
            data-testid="audit-search"
            className="pl-9"
          />
        </div>
        <select
          aria-label={t("owner.audit.action")}
          data-testid="audit-action-filter"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          className="focus-ring h-11 rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground"
        >
          <option value="">{t("owner.audit.allActions")}</option>
          {actions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <span className="text-sm text-muted-foreground" data-testid="audit-count">
          {filtered.length} / {sorted.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={ScrollText} title={t("owner.audit.empty")} />
      ) : (
        <TableWrap label={t("owner.audit.title")}>
          <Table>
            <THead>
              <TR>
                <TH>{t("owner.audit.time")}</TH>
                <TH>{t("owner.audit.actor")}</TH>
                <TH>{t("owner.audit.action")}</TH>
                <TH>{t("owner.audit.entity")}</TH>
                <TH>{t("owner.audit.summary")}</TH>
              </TR>
            </THead>
            <TBody>
              {filtered.slice(0, 300).map((a) => (
                <TR key={a.id} data-testid={`audit-row-${a.id}`}>
                  <TD className="whitespace-nowrap text-xs text-muted-foreground" title={a.createdAt}>
                    {formatDateTime(a.createdAt, tz, lang)}
                  </TD>
                  <TD>
                    <p className="font-medium text-foreground">{a.actorName}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.actorRole === "super_admin"
                        ? t("role.super_admin")
                        : a.actorRole === "warden"
                          ? t("role.warden")
                          : a.actorRole === "student"
                            ? t("role.student")
                            : a.actorRole}
                    </p>
                  </TD>
                  <TD>
                    <code className="rounded-md bg-surface-2 px-1.5 py-0.5 text-xs font-semibold text-foreground">{a.action}</code>
                  </TD>
                  <TD className="text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">{a.entityType}</p>
                    <p>{a.entityId}</p>
                  </TD>
                  <TD className="max-w-md text-foreground">{a.summary}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}

      <section aria-labelledby="audit-logins-heading">
        <h2 id="audit-logins-heading" className="mb-3 flex items-center gap-2 text-lg font-semibold text-foreground">
          <LogIn className="size-4 text-brand" aria-hidden="true" />
          {t("owner.audit.loginHistory")}
        </h2>
        {logins.length === 0 ? (
          <EmptyState icon={LogIn} title={t("owner.audit.noLogins")} />
        ) : (
          <ul className="space-y-2" data-testid="audit-logins">
            {logins.slice(0, 30).map((l) => (
              <li
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm"
                data-testid={`audit-login-${l.id}`}
              >
                <div className="flex items-center gap-2">
                  <Badge tone="neutral">{l.actorRole === "super_admin" ? t("role.super_admin") : l.actorName}</Badge>
                  <span className="font-medium text-foreground">{l.summary}</span>
                </div>
                <span className="text-xs text-muted-foreground">{formatSmartDateTime(l.createdAt, now, tz, lang)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
