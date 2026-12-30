"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bug,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Image as ImageIcon,
  Inbox,
  Megaphone,
  MessageSquareText,
  RefreshCw,
  SearchCheck,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { IssueFollowupsSection } from "@/app/owner/issues/issue-followups-section";
import { IssueScreenshotSection } from "@/app/owner/issues/issue-screenshot-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { SelectField, TextAreaField } from "@/components/ui/form";
import { Alert, EmptyState, LoadingScreen, PageHeader, SegmentedControl, StatCard } from "@/components/ui/misc";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatSmartDateTime } from "@/lib/domain/time";
import { deleteDemoIssueScreenshot, loadDemoIssues, updateDemoIssue } from "@/lib/issues/demo-store";
import { issueKindTone, issueSeverityTone, issueStatusTone } from "@/lib/issues/presentation";
import {
  GITHUB_ISSUES_URL,
  ISSUE_KINDS,
  ISSUE_STATUSES,
  isIssueStatusResolved,
  type IssueKind,
  type IssueReport,
  type IssueStatus,
} from "@/lib/issues/types";

type FilterKey = "all" | IssueStatus;
type KindFilterKey = "all" | IssueKind;

interface IssuesResponse {
  ok?: boolean;
  issues?: IssueReport[];
  error?: { message?: string };
}

interface UpdateResponse {
  ok?: boolean;
  issue?: IssueReport;
  error?: { message?: string };
}

export default function OwnerIssuesPage() {
  const { t, lang, db, state, toast } = useApp();
  const now = useNow(60_000);
  const neon = state.backend === "neon";
  const tz = db?.institution.timezone ?? "Asia/Kolkata";

  const [issues, setIssues] = useState<IssueReport[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [kindFilter, setKindFilter] = useState<KindFilterKey>("all");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusDraft, setStatusDraft] = useState<IssueStatus>("open");
  const [noteDraft, setNoteDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deletingScreenshot, setDeletingScreenshot] = useState(false);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoadError(null);
    if (!neon) {
      setIssues(loadDemoIssues());
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/issues", { cache: "no-store", credentials: "same-origin" });
      const body = (await response.json().catch(() => null)) as IssuesResponse | null;
      if (!response.ok || !body?.ok || !Array.isArray(body.issues)) {
        setLoadError(t("issues.loadError"));
        return;
      }
      setIssues(body.issues);
    } catch {
      setLoadError(t("issues.loadError"));
    } finally {
      setLoading(false);
    }
  }, [neon, t]);

  useEffect(() => {
    // Load the inbox when the page mounts (async state updates are intentional).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const all = issues ?? [];
  const selected = selectedId ? all.find((issue) => issue.id === selectedId) ?? null : null;

  const counts = {
    open: all.filter((issue) => issue.status === "open").length,
    triaged: all.filter((issue) => issue.status === "triaged").length,
    resolved: all.filter((issue) => issue.status === "resolved").length,
  };
  const visible = all.filter(
    (issue) =>
      (filter === "all" || issue.status === filter) &&
      (kindFilter === "all" || issue.kind === kindFilter),
  );

  const filterOptions: { value: FilterKey; label: string; testId: string }[] = [
    { value: "all", label: `${t("issues.filterAll")} (${all.length})`, testId: "issues-filter-all" },
    ...ISSUE_STATUSES.map((status) => ({
      value: status as FilterKey,
      label: `${t(`issues.status.${status}` as Parameters<typeof t>[0])} (${all.filter((i) => i.status === status).length})`,
      testId: `issues-filter-${status}`,
    })),
  ];

  const kindFilterOptions: { value: KindFilterKey; label: string; testId: string }[] = [
    { value: "all", label: `${t("issues.allKinds")} (${all.length})`, testId: "kind-filter-all" },
    ...ISSUE_KINDS.map((kind) => ({
      value: kind as KindFilterKey,
      label: `${t(`issues.kindBadge.${kind}` as Parameters<typeof t>[0])} (${all.filter((i) => i.kind === kind).length})`,
      testId: `kind-filter-${kind}`,
    })),
  ];

  const openIssue = (issue: IssueReport) => {
    setSelectedId(issue.id);
    setStatusDraft(issue.status);
    setNoteDraft(issue.resolutionNote ?? "");
    setSaveError(null);
    setScreenshotError(null);
  };

  const closeIssue = () => {
    setSelectedId(null);
    setSaveError(null);
    setScreenshotError(null);
  };

  const deleteSelectedScreenshot = async () => {
    if (!selected || !selected.screenshot || deletingScreenshot) return;
    if (!isIssueStatusResolved(selected.status)) return;
    setDeletingScreenshot(true);
    setScreenshotError(null);
    try {
      let updated: IssueReport | null = null;
      if (neon) {
        const response = await fetch("/api/issues/screenshot", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ issueId: selected.id }),
        });
        const body = (await response.json().catch(() => null)) as UpdateResponse | null;
        if (!response.ok || !body?.ok || !body.issue) {
          setScreenshotError(
            response.status === 429 ? t("issues.rateLimited") : t("issues.screenshotDeleteError"),
          );
          return;
        }
        updated = body.issue;
      } else {
        const result = deleteDemoIssueScreenshot(selected.id);
        if (!result.ok) {
          setScreenshotError(t("issues.screenshotDeleteError"));
          return;
        }
        updated = result.issue;
      }
      const saved = updated;
      setIssues((prev) => (prev ? prev.map((issue) => (issue.id === saved.id ? saved : issue)) : prev));
      toast(t("issues.screenshotDeleted"), "success");
    } catch {
      setScreenshotError(t("issues.screenshotDeleteError"));
    } finally {
      setDeletingScreenshot(false);
    }
  };

  const saveSelected = async () => {
    if (!selected || saving) return;
    if (noteDraft.trim().length > 1000) {
      setSaveError(t("issues.updateError"));
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      let updated: IssueReport | null = null;
      if (neon) {
        const response = await fetch("/api/issues", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ id: selected.id, status: statusDraft, note: noteDraft }),
        });
        const body = (await response.json().catch(() => null)) as UpdateResponse | null;
        if (!response.ok || !body?.ok || !body.issue) {
          setSaveError(t("issues.updateError"));
          return;
        }
        updated = body.issue;
      } else {
        updated = updateDemoIssue(selected.id, statusDraft, noteDraft);
        if (!updated) {
          setSaveError(t("issues.updateError"));
          return;
        }
      }
      const saved = updated;
      setIssues((prev) => (prev ? prev.map((issue) => (issue.id === saved.id ? saved : issue)) : prev));
      setStatusDraft(saved.status);
      setNoteDraft(saved.resolutionNote ?? "");
      setSelectedId(null);
      toast(t("issues.saved"), "success");
    } catch {
      setSaveError(t("issues.updateError"));
    } finally {
      setSaving(false);
    }
  };

  const reporterText = (issue: IssueReport): string =>
    issue.reporterName || issue.reporterEmail || t("issues.reporterAnonymous");

  return (
    <div className="space-y-6" data-testid="owner-issues-page">
      <PageHeader
        title={t("issues.inboxTitle")}
        description={t("issues.inboxSubtitle")}
        actions={
          <>
            <Button asChild variant="secondary" size="md">
              <Link href="/owner/updates" data-testid="owner-updates-link">
                <Megaphone aria-hidden="true" />
                {t("issues.updatesTitle")}
              </Link>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => void refresh()}
              loading={loading}
              data-testid="issues-refresh"
            >
              {!loading ? <RefreshCw aria-hidden="true" /> : null}
              {t("issues.refresh")}
            </Button>
            <Button asChild variant="secondary" size="md">
              <a href={GITHUB_ISSUES_URL} target="_blank" rel="noopener noreferrer" data-testid="issues-github-link">
                <ExternalLink aria-hidden="true" />
                {t("issues.githubLink")}
              </a>
            </Button>
          </>
        }
      />

      {!neon ? (
        <Alert tone="warning" data-testid="issues-demo-hint">
          {t("issues.demoHint")}
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("issues.totalCount")}
          value={issues === null ? "—" : all.length}
          icon={Inbox}
          tone="brand"
          testId="issues-stat-total"
        />
        <StatCard
          label={t("issues.openCount")}
          value={issues === null ? "—" : counts.open}
          icon={Bug}
          tone="warning"
          testId="issues-stat-open"
        />
        <StatCard
          label={t("issues.triagedCount")}
          value={issues === null ? "—" : counts.triaged}
          icon={SearchCheck}
          tone="info"
          testId="issues-stat-triaged"
        />
        <StatCard
          label={t("issues.resolvedCount")}
          value={issues === null ? "—" : counts.resolved}
          icon={CheckCircle2}
          tone="success"
          testId="issues-stat-resolved"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            options={kindFilterOptions}
            value={kindFilter}
            onChange={setKindFilter}
            ariaLabel={t("issues.filterKindLabel")}
          />
          <SegmentedControl
            options={filterOptions}
            value={filter}
            onChange={setFilter}
            ariaLabel={t("issues.filterLabel")}
          />
        </div>
      </div>

      {loadError ? (
        <Alert tone="danger" data-testid="issues-load-error">
          {loadError}
        </Alert>
      ) : null}

      {issues === null && loading ? (
        <LoadingScreen label={t("issues.loading")} fullPage={false} />
      ) : issues === null ? (
        <EmptyState
          icon={Bug}
          title={t("issues.empty")}
          action={
            <Button type="button" variant="secondary" onClick={() => void refresh()} data-testid="issues-retry">
              {t("issues.refresh")}
            </Button>
          }
        />
      ) : visible.length === 0 ? (
        <div data-testid="issues-empty">
          <EmptyState
            icon={Inbox}
            title={filter === "all" && kindFilter === "all" ? t("issues.empty") : t("issues.emptyFiltered")}
          />
        </div>
      ) : (
        <TableWrap label={t("issues.inboxTitle")}>
          <Table data-testid="issues-table">
            <THead>
              <TR>
                <TH>{t("issues.reference")}</TH>
                <TH>{t("issues.colTitle")}</TH>
                <TH>{t("issues.colKind")}</TH>
                <TH>{t("issues.colCategory")}</TH>
                <TH>{t("issues.colSeverity")}</TH>
                <TH>{t("issues.statusLabel")}</TH>
                <TH>{t("issues.reporter")}</TH>
                <TH>{t("issues.page")}</TH>
                <TH>{t("issues.created")}</TH>
                <TH>
                  <span className="sr-only">{t("issues.open")}</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {visible.map((issue) => (
                <TR
                  key={issue.id}
                  data-testid={`issue-row-${issue.id}`}
                  data-status={issue.status}
                  data-kind={issue.kind}
                >
                  <TD className="whitespace-nowrap font-mono text-xs font-semibold text-foreground">
                    {issue.reference}
                  </TD>
                  <TD className="min-w-56 max-w-sm">
                    <p className="font-semibold leading-snug text-foreground">{issue.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {issue.description}
                    </p>
                    {issue.screenshot || issue.followups.length > 0 ? (
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-medium text-muted-foreground">
                        {issue.screenshot ? (
                          <span
                            className="inline-flex items-center gap-1"
                            data-testid={`issue-row-screenshot-${issue.id}`}
                          >
                            <ImageIcon className="size-3.5" aria-hidden="true" />
                            {t("issues.hasScreenshot")}
                          </span>
                        ) : null}
                        {issue.followups.length > 0 ? (
                          <span
                            className="inline-flex items-center gap-1"
                            data-testid={`issue-row-followups-${issue.id}`}
                          >
                            <MessageSquareText className="size-3.5" aria-hidden="true" />
                            {t("issues.followupsCount", { count: issue.followups.length })}
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </TD>
                  <TD>
                    <Badge tone={issueKindTone(issue.kind)}>
                      {t(`issues.kindBadge.${issue.kind}` as Parameters<typeof t>[0])}
                    </Badge>
                  </TD>
                  <TD className="whitespace-nowrap text-xs text-muted-foreground">
                    {t(`issues.category.${issue.category}` as Parameters<typeof t>[0])}
                  </TD>
                  <TD>
                    <Badge tone={issueSeverityTone(issue.severity)}>
                      {t(`issues.severity.${issue.severity}` as Parameters<typeof t>[0]).split(" — ")[0]}
                    </Badge>
                  </TD>
                  <TD>
                    <Badge tone={issueStatusTone(issue.status)}>
                      {t(`issues.status.${issue.status}` as Parameters<typeof t>[0])}
                    </Badge>
                  </TD>
                  <TD className="max-w-44">
                    <p className="truncate text-xs font-medium text-foreground">{reporterText(issue)}</p>
                    {issue.reporterEmail && issue.reporterName ? (
                      <p className="truncate text-[11px] text-muted-foreground">{issue.reporterEmail}</p>
                    ) : null}
                  </TD>
                  <TD className="max-w-40">
                    <span className="block truncate font-mono text-[11px] text-muted-foreground" title={issue.pageUrl ?? undefined}>
                      {issue.pageUrl ?? "—"}
                    </span>
                  </TD>
                  <TD className="whitespace-nowrap text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="size-3.5" aria-hidden="true" />
                      {formatSmartDateTime(issue.createdAt, now, tz, lang)}
                    </span>
                  </TD>
                  <TD>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openIssue(issue)}
                      data-testid={`issue-open-${issue.id}`}
                    >
                      {t("issues.open")}
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}

      <Modal
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) closeIssue();
        }}
        title={selected ? t("issues.triageTitle", { reference: selected.reference }) : t("issues.inboxTitle")}
        description={selected?.title}
        testId="issue-dialog"
        size="xl"
        closeLabel={t("common.close")}
        icon={<Bug className="size-5 text-brand" aria-hidden="true" />}
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={issueKindTone(selected.kind)} data-testid="issue-kind-badge">
                {t(`issues.kindBadge.${selected.kind}` as Parameters<typeof t>[0])}
              </Badge>
              <Badge tone={issueStatusTone(selected.status)} data-testid="issue-status-badge">
                {t(`issues.status.${selected.status}` as Parameters<typeof t>[0])}
              </Badge>
              <Badge tone={issueSeverityTone(selected.severity)}>
                {t(`issues.severity.${selected.severity}` as Parameters<typeof t>[0])}
              </Badge>
              <Badge tone="outline">
                {t(`issues.category.${selected.category}` as Parameters<typeof t>[0])}
              </Badge>
            </div>

            <div className="rounded-2xl border border-border bg-surface-2/60 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("issues.details")}
              </h3>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold text-muted-foreground">{t("issues.reporter")}</dt>
                  <dd className="mt-0.5 text-foreground">
                    {reporterText(selected)}
                    {selected.reporterEmail && selected.reporterName ? (
                      <span className="block text-xs text-muted-foreground">{selected.reporterEmail}</span>
                    ) : null}
                    {selected.reporterRole ? (
                      <span className="block text-xs text-muted-foreground">
                        {t(`role.${selected.reporterRole}` as Parameters<typeof t>[0])}
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-muted-foreground">{t("issues.page")}</dt>
                  <dd className="mt-0.5 break-all font-mono text-xs text-foreground">{selected.pageUrl ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-muted-foreground">{t("issues.created")}</dt>
                  <dd className="mt-0.5 text-foreground">
                    {formatSmartDateTime(selected.createdAt, now, tz, lang)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-muted-foreground">{t("issues.resolvedAt")}</dt>
                  <dd className="mt-0.5 text-foreground">
                    {selected.resolvedAt ? formatSmartDateTime(selected.resolvedAt, now, tz, lang) : "—"}
                  </dd>
                </div>
              </dl>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("issues.description")}
              </h3>
              <p className="mt-1.5 whitespace-pre-wrap rounded-2xl border border-border bg-surface p-3.5 text-sm leading-relaxed text-foreground">
                {selected.description}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("issues.correction")}
              </h3>
              {selected.correction ? (
                <p
                  data-testid="issue-correction"
                  className="mt-1.5 whitespace-pre-wrap rounded-2xl border border-border bg-surface p-3.5 text-sm leading-relaxed text-foreground"
                >
                  {selected.correction}
                </p>
              ) : (
                <p className="mt-1.5 text-sm text-muted-foreground">{t("issues.correctionEmpty")}</p>
              )}
            </div>

            <IssueScreenshotSection
              screenshot={selected.screenshot}
              canDelete={isIssueStatusResolved(selected.status)}
              deleting={deletingScreenshot}
              error={screenshotError}
              onDelete={() => void deleteSelectedScreenshot()}
            />

            <IssueFollowupsSection followups={selected.followups} />

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("issues.diagnostics")}
              </h3>
              {selected.diagnostics && Object.keys(selected.diagnostics).length > 0 ? (
                <pre className="hos-scroll mt-1.5 max-h-48 overflow-auto rounded-2xl border border-border bg-surface-2/70 p-3 text-xs leading-relaxed text-foreground">
                  {JSON.stringify(selected.diagnostics, null, 2)}
                </pre>
              ) : (
                <p className="mt-1.5 text-sm text-muted-foreground">{t("issues.diagnosticsEmpty")}</p>
              )}
            </div>

            <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
              <SelectField
                id="issue-status"
                label={t("issues.statusLabel")}
                value={statusDraft}
                onChange={(event) => setStatusDraft(event.target.value as IssueStatus)}
                data-testid="issue-status-select"
              >
                {ISSUE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t(`issues.status.${status}` as Parameters<typeof t>[0])}
                  </option>
                ))}
              </SelectField>
              <TextAreaField
                id="issue-note"
                label={t("issues.noteLabel")}
                value={noteDraft}
                onChange={(event) => setNoteDraft(event.target.value)}
                placeholder={t("issues.notePlaceholder")}
                rows={3}
                maxLength={1000}
                data-testid="issue-note"
              />
              {saveError ? (
                <Alert tone="danger" data-testid="issue-save-error">
                  {saveError}
                </Alert>
              ) : null}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="button" variant="secondary" onClick={closeIssue} data-testid="issue-cancel">
                  {t("common.cancel")}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  loading={saving}
                  onClick={() => void saveSelected()}
                  data-testid="issue-save"
                >
                  {saving ? t("issues.saving") : t("issues.save")}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
