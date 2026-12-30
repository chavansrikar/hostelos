"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  MessageSquareText,
  Search,
  SearchCheck,
  Send,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { AceCampusFooter, AceNoticeStrip } from "@/components/shared/ace-campus";
import { DemoPill } from "@/components/shared/demo";
import { LanguagePill } from "@/components/shared/language";
import { Logo } from "@/components/shared/logo";
import { ScreenshotView } from "@/components/shared/screenshot-view";
import { ThemeToggle } from "@/components/shared/theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import type { TranslationKey } from "@/i18n";
import { formatSmartDateTime } from "@/lib/domain/time";
import { addDemoFollowup, findDemoIssueByReference } from "@/lib/issues/demo-store";
import { issueKindTone, issueSeverityTone, issueStatusTone } from "@/lib/issues/presentation";
import { projectIssueStatusView } from "@/lib/issues/screenshot";
import {
  ISSUE_FOLLOWUP_KINDS,
  isIssueStatusResolved,
  MAX_FOLLOWUP_CHARS,
  type IssueFollowup,
  type IssueFollowupKind,
  type IssueKind,
  type IssueStatusView,
} from "@/lib/issues/types";
import { issueFollowupSchema, issueStatusQuerySchema } from "@/lib/issues/validation";

interface StatusResponse {
  ok?: boolean;
  report?: IssueStatusView;
  error?: { code?: string; message?: string };
}

interface FollowupResponse {
  ok?: boolean;
  followup?: IssueFollowup;
  error?: { code?: string; message?: string };
}

const KIND_BADGE_KEYS: Record<IssueKind, TranslationKey> = {
  issue: "issues.kindBadge.issue",
  suggestion: "issues.kindBadge.suggestion",
  feedback: "issues.kindBadge.feedback",
};

/**
 * Public report tracker: anyone with a HOS-XXXXXXXX reference can see the
 * public-safe report status, attached screenshot and follow-ups. Follow-ups
 * unlock only after the owner resolves or closes the report. Works against
 * `/api/issues/status` in Neon mode or localStorage in demo mode.
 */
export function ReportStatusView() {
  const { t, lang, db, state, profile } = useApp();
  const now = useNow(60_000);
  const searchParams = useSearchParams();
  const neon = state.backend === "neon";
  const tz = db?.institution.timezone ?? "Asia/Kolkata";
  const initialReference = (searchParams.get("reference") ?? "").trim().toUpperCase().slice(0, 12);

  const [referenceInput, setReferenceInput] = useState(initialReference);
  const [report, setReport] = useState<IssueStatusView | null>(null);
  const [loading, setLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [followupKind, setFollowupKind] = useState<IssueFollowupKind>("feedback");
  const [followupBody, setFollowupBody] = useState("");
  const [followupSubmitting, setFollowupSubmitting] = useState(false);
  const [followupError, setFollowupError] = useState<string | null>(null);
  const [followupSuccess, setFollowupSuccess] = useState<string | null>(null);

  const lookup = useCallback(
    async (rawReference: string) => {
      const parsed = issueStatusQuerySchema.safeParse({ reference: rawReference });
      setLookupError(null);
      setFollowupError(null);
      setFollowupSuccess(null);
      if (!parsed.success) {
        setReport(null);
        setLookupError(t("issues.trackInvalidReference"));
        return;
      }
      const reference = parsed.data.reference;
      setReferenceInput(reference);
      setLoading(true);
      try {
        let nextReport: IssueStatusView | null = null;
        if (!neon) {
          const found = findDemoIssueByReference(reference);
          if (found) nextReport = projectIssueStatusView(found);
        } else {
          const response = await fetch(`/api/issues/status?reference=${encodeURIComponent(reference)}`, {
            cache: "no-store",
            credentials: "same-origin",
          });
          const body = (await response.json().catch(() => null)) as StatusResponse | null;
          if (response.ok && body?.ok && body.report) {
            nextReport = body.report;
          } else if (response.status === 404) {
            setReport(null);
            setLookupError(t("issues.trackNotFound"));
            return;
          } else if (response.status === 429) {
            setReport(null);
            setLookupError(t("issues.trackRateLimited"));
            return;
          } else if (response.status === 422) {
            setReport(null);
            setLookupError(t("issues.trackInvalidReference"));
            return;
          } else {
            setReport(null);
            setLookupError(t("issues.trackLookupError"));
            return;
          }
        }
        if (!nextReport) {
          setReport(null);
          setLookupError(t("issues.trackNotFound"));
          return;
        }
        setReport(nextReport);
        try {
          window.history.replaceState(
            null,
            "",
            `/report/status?reference=${encodeURIComponent(reference)}`,
          );
        } catch {
          // History updates are best-effort (e.g. sandboxed frames).
        }
      } catch {
        setReport(null);
        setLookupError(t("issues.trackLookupError"));
      } finally {
        setLoading(false);
      }
    },
    [neon, t],
  );

  // Auto-look up the reference from `?reference=` once per value. A ref (rather
  // than an effect-local flag) keeps React Strict Mode's double effect from
  // firing two lookups, while still skipping the initial empty query.
  const autoLookupRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialReference || autoLookupRef.current === initialReference) return;
    autoLookupRef.current = initialReference;
    void lookup(initialReference);
  }, [initialReference, lookup]);

  const onLookupSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    void lookup(referenceInput);
  };

  const submitFollowup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!report || followupSubmitting) return;
    setFollowupError(null);
    setFollowupSuccess(null);
    const parsed = issueFollowupSchema.safeParse({
      reference: report.reference,
      kind: followupKind,
      body: followupBody,
    });
    if (!parsed.success) {
      setFollowupError(t("issues.followupInvalid"));
      return;
    }
    setFollowupSubmitting(true);
    try {
      if (!neon) {
        const result = addDemoFollowup(
          parsed.data.reference,
          parsed.data.kind,
          parsed.data.body,
          profile ? { profileId: profile.id, name: profile.fullName, role: profile.role } : null,
        );
        if (!result.ok) {
          setFollowupError(
            result.reason === "notResolved"
              ? t("issues.followupsLocked")
              : result.reason === "notFound"
                ? t("issues.trackNotFound")
                : t("issues.followupInvalid"),
          );
          return;
        }
        const added = result.followup;
        setReport((prev) => (prev ? { ...prev, followups: [...prev.followups, added] } : prev));
        setFollowupBody("");
        setFollowupSuccess(t("issues.followupSuccess"));
        return;
      }
      const response = await fetch("/api/issues/status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(parsed.data),
      });
      const body = (await response.json().catch(() => null)) as FollowupResponse | null;
      if (response.status === 201 && body?.ok && body.followup) {
        const added = body.followup;
        setReport((prev) => (prev ? { ...prev, followups: [...prev.followups, added] } : prev));
        setFollowupBody("");
        setFollowupSuccess(t("issues.followupSuccess"));
      } else if (response.status === 429) {
        setFollowupError(t("issues.followupRateLimited"));
      } else if (response.status === 409) {
        setFollowupError(t("issues.followupsLocked"));
      } else if (response.status === 422) {
        setFollowupError(t("issues.followupInvalid"));
      } else {
        setFollowupError(t("issues.followupError"));
      }
    } catch {
      setFollowupError(t("issues.followupError"));
    } finally {
      setFollowupSubmitting(false);
    }
  };

  const resolved = report ? isIssueStatusResolved(report.status) : false;

  return (
    <div className="hos-cosmos relative min-h-dvh overflow-x-hidden" data-testid="report-status-page">
      <div className="pointer-events-none absolute inset-0 overflow-hidden hos-decor" aria-hidden="true">
        <div className="hos-grid-fade absolute inset-0 opacity-50" />
        <div className="hos-orb hos-orb-indigo -right-28 -top-24 size-[24rem]" />
        <div className="hos-orb hos-orb-cyan -left-24 top-40 size-[20rem]" />
      </div>

      <AceNoticeStrip />
      <header className="relative z-40 border-b border-border/80 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 w-full max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <Link href="/" className="focus-ring rounded-xl" aria-label="HOSTELOS">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguagePill />
            <DemoPill />
          </div>
        </div>
      </header>

      <main id="main" className="relative mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="hos-link focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> {t("issues.backHome")}
          </Link>
          <Link
            href="/report"
            data-testid="status-report-link"
            className="hos-link focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold"
          >
            {t("issues.reportProblem")} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-3">
          <span className="hos-chip">
            <span className="hos-pulse-dot text-info" aria-hidden="true" />
            {t("issues.publicIssueTracker")}
          </span>
          <div className="mt-4 flex items-start gap-3.5">
            <span
              className="hos-icon-tile mt-0.5 inline-flex size-12 shrink-0 items-center justify-center rounded-2xl text-white"
              aria-hidden="true"
            >
              <SearchCheck className="size-6" />
            </span>
            <div className="min-w-0">
              <h1 className="text-balance font-display text-2xl font-semibold leading-tight tracking-tight sm:text-[2rem]">
                <span className="hos-gradient-text">{t("issues.trackTitle")}</span>
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {t("issues.trackSubtitle")}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-4">
          {!neon ? (
            <Alert tone="warning" data-testid="status-demo-hint">
              {t("issues.trackDemoHint")}
            </Alert>
          ) : null}

          <div className="hos-panel rounded-3xl p-5 sm:p-6">
            <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={onLookupSubmit} noValidate>
              <TextField
                id="status-reference"
                label={t("issues.trackReferenceLabel")}
                value={referenceInput}
                onChange={(event) => setReferenceInput(event.target.value.toUpperCase())}
                placeholder={t("issues.trackReferencePlaceholder")}
                maxLength={12}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="font-mono uppercase tracking-wide"
                fieldClassName="min-w-0 flex-1"
                data-testid="status-reference-input"
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={loading}
                className="shrink-0"
                data-testid="status-lookup"
              >
                {!loading ? <Search aria-hidden="true" /> : null}
                {loading ? t("issues.trackLookingUp") : t("issues.trackLookup")}
              </Button>
            </form>
            {lookupError && !report ? (
              <Alert tone="danger" className="mt-4" data-testid="status-error">
                {lookupError}
              </Alert>
            ) : null}
          </div>

          {report ? (
            <section className="hos-panel space-y-5 rounded-3xl p-5 sm:p-6" data-testid="status-report">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={issueKindTone(report.kind)}>{t(KIND_BADGE_KEYS[report.kind])}</Badge>
                    <Badge tone={issueSeverityTone(report.severity)}>
                      {t(`issues.severity.${report.severity}` as TranslationKey).split(" — ")[0]}
                    </Badge>
                    <Badge tone="outline">
                      {t(`issues.category.${report.category}` as TranslationKey)}
                    </Badge>
                  </div>
                  <h2 className="mt-2 text-balance font-display text-xl font-semibold leading-snug text-foreground sm:text-2xl">
                    {report.title}
                  </h2>
                  <p className="mt-1 font-mono text-xs font-semibold tracking-wide text-muted-foreground">
                    {report.reference}
                  </p>
                </div>
                <Badge
                  tone={issueStatusTone(report.status)}
                  size="md"
                  data-testid="status-badge"
                  data-status={report.status}
                >
                  {t(`issues.status.${report.status}` as TranslationKey)}
                </Badge>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("issues.description")}
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap rounded-2xl border border-border bg-surface p-3.5 text-sm leading-relaxed text-foreground">
                  {report.description}
                </p>
              </div>

              {report.correction ? (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("issues.correction")}
                  </h3>
                  <p
                    data-testid="status-correction"
                    className="mt-1.5 whitespace-pre-wrap rounded-2xl border border-border bg-surface p-3.5 text-sm leading-relaxed text-foreground"
                  >
                    {report.correction}
                  </p>
                </div>
              ) : null}

              <dl className="grid gap-3 rounded-2xl border border-border bg-surface-2/60 p-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-semibold text-muted-foreground">{t("issues.reportedOn")}</dt>
                  <dd className="mt-0.5 text-foreground">
                    {formatSmartDateTime(report.createdAt, now, tz, lang)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-muted-foreground">{t("issues.lastUpdated")}</dt>
                  <dd className="mt-0.5 text-foreground">
                    {formatSmartDateTime(report.updatedAt, now, tz, lang)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-muted-foreground">{t("issues.resolvedAt")}</dt>
                  <dd className="mt-0.5 text-foreground">
                    {report.resolvedAt ? formatSmartDateTime(report.resolvedAt, now, tz, lang) : "—"}
                  </dd>
                </div>
              </dl>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("issues.resolution")}
                </h3>
                {report.resolutionNote ? (
                  <p
                    data-testid="status-resolution"
                    className="mt-1.5 whitespace-pre-wrap rounded-2xl border border-border bg-surface p-3.5 text-sm leading-relaxed text-foreground"
                  >
                    {report.resolutionNote}
                  </p>
                ) : (
                  <p className="mt-1.5 text-sm text-muted-foreground">{t("issues.resolutionEmpty")}</p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("issues.screenshotForReport")}
                </h3>
                {report.screenshot ? (
                  <ScreenshotView screenshot={report.screenshot} testId="status-screenshot" className="mt-2" />
                ) : (
                  <p
                    data-testid="status-screenshot-empty"
                    className="mt-1.5 text-sm text-muted-foreground"
                  >
                    {t("issues.screenshotNone")}
                  </p>
                )}
              </div>

              <div data-testid="status-followups">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("issues.followupsTitle")}
                  </h3>
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("issues.followupsCount", { count: report.followups.length })}
                  </span>
                </div>
                {report.followups.length === 0 ? (
                  <p className="mt-1.5 text-sm text-muted-foreground" data-testid="status-followups-empty">
                    {t("issues.followupsEmpty")}
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2" data-testid="status-followup-list">
                    {report.followups.map((followup) => (
                      <li
                        key={followup.id}
                        data-testid="status-followup-item"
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

              {resolved ? (
                <form
                  className="space-y-3 rounded-2xl border border-border bg-surface p-4"
                  onSubmit={submitFollowup}
                  noValidate
                  data-testid="followup-form"
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"
                      aria-hidden="true"
                    >
                      <MessageSquareText className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold leading-snug text-foreground">
                        {t("issues.followupFormTitle")}
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {t("issues.followupsHint")}
                      </p>
                    </div>
                  </div>
                  <SelectField
                    id="status-followup-kind"
                    label={t("issues.followupKindLabel")}
                    value={followupKind}
                    onChange={(event) => setFollowupKind(event.target.value as IssueFollowupKind)}
                    data-testid="followup-kind"
                  >
                    {ISSUE_FOLLOWUP_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {t(
                          kind === "suggestion"
                            ? "issues.followup.kind.suggestion"
                            : "issues.followup.kind.feedback",
                        )}
                      </option>
                    ))}
                  </SelectField>
                  <TextAreaField
                    id="status-followup-body"
                    label={t("issues.followupBodyLabel")}
                    value={followupBody}
                    onChange={(event) => setFollowupBody(event.target.value)}
                    placeholder={t("issues.followupBodyPlaceholder")}
                    rows={3}
                    maxLength={MAX_FOLLOWUP_CHARS}
                    data-testid="followup-body"
                  />
                  <p className="text-xs text-muted-foreground" data-testid="followup-identity">
                    {profile
                      ? t("issues.followupSignedInAs", { name: profile.fullName })
                      : t("issues.followupAnonymousHint")}
                  </p>
                  {followupError ? (
                    <Alert tone="danger" data-testid="followup-error">
                      {followupError}
                    </Alert>
                  ) : null}
                  {followupSuccess ? (
                    <Alert tone="success" data-testid="followup-success">
                      {followupSuccess}
                    </Alert>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      loading={followupSubmitting}
                      data-testid="followup-submit"
                    >
                      {!followupSubmitting ? <Send aria-hidden="true" /> : null}
                      {followupSubmitting ? t("issues.followupSubmitting") : t("issues.followupSubmit")}
                    </Button>
                  </div>
                </form>
              ) : (
                <Alert tone="info" data-testid="followup-locked">
                  {t("issues.followupsLocked")}
                </Alert>
              )}
            </section>
          ) : null}
        </div>
      </main>
      <AceCampusFooter />
    </div>
  );
}
