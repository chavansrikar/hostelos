"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bug,
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  Megaphone,
  MessageSquareText,
  Send,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { AceCampusFooter, AceNoticeStrip } from "@/components/shared/ace-campus";
import { DemoPill } from "@/components/shared/demo";
import { LanguagePill } from "@/components/shared/language";
import { Logo } from "@/components/shared/logo";
import { ScreenshotAnnotator } from "@/components/shared/screenshot-annotator";
import { ThemeToggle } from "@/components/shared/theme";
import { Alert, SegmentedControl, type SegmentOption } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import type { TranslationKey } from "@/i18n";
import { addDemoIssue } from "@/lib/issues/demo-store";
import {
  GITHUB_ISSUES_URL,
  ISSUE_CATEGORIES_BY_KIND,
  ISSUE_KINDS,
  ISSUE_SEVERITIES,
  isIssueStatus,
  type IssueCategory,
  type IssueKind,
  type IssueReport,
  type IssueScreenshot,
  type IssueSeverity,
} from "@/lib/issues/types";
import { issueSubmitSchema } from "@/lib/issues/validation";

const FIELD_KEYS = ["title", "description", "pageUrl", "correction"] as const;
type FieldName = (typeof FIELD_KEYS)[number];

const KIND_LABEL_KEYS: Record<IssueKind, TranslationKey> = {
  issue: "issues.kind.issue",
  suggestion: "issues.kind.suggestion",
  feedback: "issues.kind.feedback",
};

const KIND_HINT_KEYS: Record<IssueKind, TranslationKey> = {
  issue: "issues.kindIssueHint",
  suggestion: "issues.kindSuggestionHint",
  feedback: "issues.kindFeedbackHint",
};

function isIssueKind(value: string | null): value is IssueKind {
  return value !== null && (ISSUE_KINDS as readonly string[]).includes(value);
}

function resolveInitialKind(initialKind: IssueKind | undefined, raw: string | null): IssueKind {
  if (initialKind) return initialKind;
  return isIssueKind(raw) ? raw : "issue";
}

function initialCategory(raw: string | null, kind: IssueKind): IssueCategory {
  const allowed = ISSUE_CATEGORIES_BY_KIND[kind];
  return raw && (allowed as readonly string[]).includes(raw) ? (raw as IssueCategory) : allowed[0];
}

/**
 * Public issue / suggestion / feedback form. Works signed in or anonymously.
 * Neon mode posts to `/api/issues`; demo mode keeps the report in this
 * browser's localStorage and says so visibly.
 */
export function ReportForm({ initialKind }: { initialKind?: IssueKind } = {}) {
  const { t, profile, state } = useApp();
  const params = useSearchParams();
  const details = params.get("details")?.slice(0, 600) ?? null;
  const source = params.get("source") ?? (details ? "error-boundary" : "report-form");

  const [kind, setKind] = useState<IssueKind>(() => resolveInitialKind(initialKind, params.get("kind")));
  const [title, setTitle] = useState(() => (params.get("title") ?? "").slice(0, 140));
  const [category, setCategory] = useState<IssueCategory>(() => {
    const startingKind = resolveInitialKind(initialKind, params.get("kind"));
    return initialCategory(params.get("category"), startingKind);
  });
  const [severity, setSeverity] = useState<IssueSeverity>("medium");
  const [description, setDescription] = useState("");
  const [pageUrl, setPageUrl] = useState(() => (params.get("page") ?? "").slice(0, 500));
  const [correction, setCorrection] = useState("");
  const [screenshot, setScreenshot] = useState<IssueScreenshot | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<IssueReport | null>(null);
  const [usedDemo, setUsedDemo] = useState(false);

  const kindOptions: SegmentOption<IssueKind>[] = ISSUE_KINDS.map((value) => ({
    value,
    label: t(KIND_LABEL_KEYS[value]),
    testId: `kind-${value}`,
  }));

  const onKindChange = (next: IssueKind) => {
    if (next === kind) return;
    setKind(next);
    setCategory(ISSUE_CATEGORIES_BY_KIND[next][0]);
  };

  const resetForAnother = () => {
    setResult(null);
    setUsedDemo(false);
    setTitle("");
    setDescription("");
    setPageUrl("");
    setCorrection("");
    setScreenshot(null);
    setScreenshotError(null);
    setFieldErrors({});
    setError(null);
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    const parsed = issueSubmitSchema.safeParse({
      kind,
      title,
      description,
      category,
      severity,
      pageUrl: pageUrl || null,
      correction: correction || null,
      screenshot: screenshot ?? null,
      diagnostics: {},
    });
    if (!parsed.success) {
      const next: Partial<Record<FieldName, string>> = {};
      let nextScreenshotError: string | null = null;
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "screenshot") {
          if (!nextScreenshotError) {
            const tooBig = issue.path.includes("imageData") && issue.code === "too_big";
            nextScreenshotError = tooBig ? t("issues.screenshotTooLong") : t("issues.screenshotInvalid");
          }
          continue;
        }
        if (typeof key === "string" && (FIELD_KEYS as readonly string[]).includes(key) && !next[key as FieldName]) {
          const field = key as FieldName;
          const tooSmall = issue.code === "too_small";
          const tooBig = issue.code === "too_big";
          next[field] =
            field === "title" && tooSmall
              ? t("issues.titleTooShort")
              : field === "title" && tooBig
                ? t("issues.titleTooLong")
                : field === "description" && tooSmall
                  ? t("issues.descriptionTooShort")
                  : field === "description" && tooBig
                    ? t("issues.descriptionTooLong")
                    : field === "pageUrl" && tooBig
                      ? t("issues.pageUrlTooLong")
                      : field === "correction" && tooBig
                        ? t("issues.correctionTooLong")
                        : issue.message;
        }
      }
      setFieldErrors(next);
      setScreenshotError(nextScreenshotError);
      setError(t("issues.errorFixFields"));
      return;
    }

    const diagnostics: Record<string, unknown> = {
      source,
      viewport: typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : null,
      browserLanguage: typeof navigator !== "undefined" ? navigator.language : null,
      online: typeof navigator !== "undefined" ? navigator.onLine : null,
      backend: state.backend,
    };
    if (details) diagnostics.details = details;

    setSubmitting(true);
    try {
      if (state.backend === "neon") {
        const response = await fetch("/api/issues", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            kind: parsed.data.kind,
            title: parsed.data.title,
            description: parsed.data.description,
            category: parsed.data.category,
            severity: parsed.data.severity,
            pageUrl: parsed.data.pageUrl,
            correction: parsed.data.correction,
            screenshot: parsed.data.screenshot,
            diagnostics,
          }),
        });
        const body = (await response.json().catch(() => null)) as
          | { ok: true; issue: IssueReport }
          | { ok: false; error?: { message?: string } }
          | null;
        if (!response.ok || !body || body.ok !== true) {
          setError(response.status === 429 ? t("issues.rateLimited") : t("issues.errorGeneric"));
          return;
        }
        setResult(body.issue);
        setUsedDemo(false);
      } else {
        const report = addDemoIssue({
          kind: parsed.data.kind,
          title: parsed.data.title,
          description: parsed.data.description,
          category: parsed.data.category,
          severity: parsed.data.severity,
          pageUrl: parsed.data.pageUrl,
          correction: parsed.data.correction,
          screenshot: parsed.data.screenshot,
          diagnostics,
          reporterProfileId: profile?.id ?? null,
          reporterName: profile?.fullName ?? null,
          reporterEmail: profile?.email ?? null,
          reporterRole: profile?.role ?? null,
        });
        setResult(report);
        setUsedDemo(true);
      }
    } catch {
      setError(t("issues.errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  };

  const HeadingIcon = kind === "issue" ? Bug : kind === "suggestion" ? Lightbulb : MessageSquareText;
  const headingTitle = kind === "issue" ? t("issues.reportTitle") : t("issues.feedbackTitle");
  const headingSubtitle = kind === "issue" ? t("issues.reportSubtitle") : t("issues.feedbackSubtitle");

  return (
    <div className="hos-cosmos relative min-h-dvh overflow-x-hidden" data-testid="report-page">
      <div className="pointer-events-none absolute inset-0 overflow-hidden hos-decor" aria-hidden="true">
        <div className="hos-grid-fade absolute inset-0 opacity-50" />
        <div className="hos-orb hos-orb-indigo -left-32 -top-28 size-[24rem]" />
        <div className="hos-orb hos-orb-cyan -right-24 top-12 size-[20rem]" />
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
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <Link
              href="/report/status"
              data-testid="report-header-status-link"
              className="hos-link focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold"
            >
              {t("issues.trackLink")} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/updates"
              data-testid="report-header-updates-link"
              className="hos-link focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold"
            >
              {t("issues.whatsNew")} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="mt-3">
          <span className="hos-chip">
            <span className="hos-pulse-dot text-success" aria-hidden="true" />
            {kind === "issue" ? t("issues.publicIssueTracker") : t("issues.publicFeedbackChannel")}
          </span>
          <div className="mt-4 flex items-start gap-3.5">
            <span
              className="hos-icon-tile mt-0.5 inline-flex size-12 shrink-0 items-center justify-center rounded-2xl text-white"
              aria-hidden="true"
            >
              <HeadingIcon className="size-6" />
            </span>
            <div className="min-w-0">
              <h1 className="text-balance font-display text-2xl font-semibold leading-tight tracking-tight sm:text-[2rem]">
                <span className="hos-gradient-text">{headingTitle}</span>
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground sm:text-base">{headingSubtitle}</p>
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-4">
          <Alert tone="warning" data-testid="report-storage-note">
            {state.backend === "neon" ? t("issues.privacyNote") : t("issues.demoNotice")}
          </Alert>

          {result ? (
            <div className="hos-panel rounded-3xl p-5 sm:p-6" data-testid="report-success">
              <div className="flex items-start gap-3">
                <span
                  className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_12px_26px_-12px_rgba(16,185,129,0.8)]"
                  aria-hidden="true"
                >
                  <CheckCircle2 className="size-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-semibold leading-snug">{t("issues.successTitle")}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {usedDemo ? t("issues.successDemoBody") : t("issues.successBody", { reference: result.reference })}
                  </p>
                </div>
              </div>
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface-2/60 px-4 py-3">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {t("issues.reference")}
                  </span>
                  <code data-testid="report-reference" className="font-mono text-base font-bold tracking-wide text-foreground">
                    {result.reference}
                  </code>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="primary" asChild>
                    <Link
                      href={`/report/status?reference=${encodeURIComponent(result.reference)}`}
                      data-testid="report-track-link"
                    >
                      {t("issues.trackLink")}
                    </Link>
                  </Button>
                  <Button type="button" variant="secondary" data-testid="report-another" onClick={resetForAnother}>
                    {t("issues.submitAnother")}
                  </Button>
                  <Button type="button" variant="secondary" asChild>
                    <a href={GITHUB_ISSUES_URL} target="_blank" rel="noopener noreferrer" data-testid="report-github">
                      <ExternalLink aria-hidden="true" /> {t("issues.githubLink")}
                    </a>
                  </Button>
                  <Button type="button" variant="secondary" asChild>
                    <Link href="/updates" data-testid="report-updates-link">
                      <Megaphone aria-hidden="true" /> {t("issues.whatsNew")}
                    </Link>
                  </Button>
                  <Button type="button" variant="secondary" asChild>
                    <Link href="/feedback" data-testid="report-feedback-link">
                      <MessageSquareText aria-hidden="true" /> {t("issues.feedbackLink")}
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="hos-panel rounded-3xl p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="font-display text-lg font-semibold leading-snug">{t("issues.formTitle")}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t("issues.formHint")}</p>
              </div>
              <form className="space-y-4" onSubmit={onSubmit} noValidate>
                  {error ? (
                    <Alert tone="danger" data-testid="report-error">
                      {error}
                    </Alert>
                  ) : null}
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold leading-snug text-foreground">{t("issues.kindLabel")}</p>
                    <SegmentedControl<IssueKind>
                      options={kindOptions}
                      value={kind}
                      onChange={onKindChange}
                      ariaLabel={t("issues.kindLabel")}
                      className="w-full sm:w-auto"
                    />
                    <p className="text-xs leading-relaxed text-muted-foreground" data-testid="kind-hint">
                      {t(KIND_HINT_KEYS[kind])}
                    </p>
                  </div>
                  <TextField
                    id="report-title"
                    label={t("issues.titleLabel")}
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t("issues.titlePlaceholder")}
                    maxLength={140}
                    error={fieldErrors.title}
                    data-testid="report-title"
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SelectField
                      id="report-category"
                      label={t("issues.categoryLabel")}
                      value={category}
                      onChange={(e) => setCategory(e.target.value as IssueCategory)}
                      data-testid="report-category"
                    >
                      {ISSUE_CATEGORIES_BY_KIND[kind].map((value) => (
                        <option key={value} value={value}>
                          {t(`issues.category.${value}` as TranslationKey)}
                        </option>
                      ))}
                    </SelectField>
                    <SelectField
                      id="report-severity"
                      label={t("issues.severityLabel")}
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                      data-testid="report-severity"
                    >
                      {ISSUE_SEVERITIES.map((value) => (
                        <option key={value} value={value}>
                          {t(`issues.severity.${value}` as TranslationKey)}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <TextAreaField
                    id="report-description"
                    label={t("issues.descriptionLabel")}
                    required
                    rows={6}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t("issues.descriptionPlaceholder")}
                    maxLength={4000}
                    error={fieldErrors.description}
                    data-testid="report-description"
                  />
                  <TextField
                    id="report-page-url"
                    label={t("issues.pageUrlLabel")}
                    hint={t("issues.pageUrlHint")}
                    value={pageUrl}
                    onChange={(e) => setPageUrl(e.target.value)}
                    placeholder="/owner/students"
                    maxLength={500}
                    error={fieldErrors.pageUrl}
                    data-testid="report-page-url"
                  />
                  <TextAreaField
                    id="report-correction"
                    label={t("issues.correctionLabel")}
                    optional={t("common.optional")}
                    hint={t("issues.correctionHint")}
                    rows={3}
                    value={correction}
                    onChange={(e) => setCorrection(e.target.value)}
                    placeholder={t("issues.correctionPlaceholder")}
                    maxLength={2000}
                    error={fieldErrors.correction}
                    data-testid="report-correction"
                  />
                  <ScreenshotAnnotator
                    value={screenshot}
                    onChange={(next) => {
                      setScreenshot(next);
                      setScreenshotError(null);
                    }}
                    error={screenshotError}
                  />
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button type="submit" variant="primary" size="lg" loading={submitting} data-testid="report-submit">
                      {submitting ? t("issues.submitting") : t("issues.submit")}
                      {!submitting ? <Send aria-hidden="true" /> : null}
                    </Button>
                    <Button type="button" variant="secondary" size="lg" asChild>
                      <a href={GITHUB_ISSUES_URL} target="_blank" rel="noopener noreferrer" data-testid="report-github">
                        <ExternalLink aria-hidden="true" /> {t("issues.githubLink")}
                      </a>
                    </Button>
                  </div>
                </form>
            </div>
          )}
        </div>
      </main>
      <AceCampusFooter />
    </div>
  );
}

/** Guards the issue status union imported from shared types for page-level typing. */
export function isKnownIssueStatus(value: string): boolean {
  return isIssueStatus(value);
}
