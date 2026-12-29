"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bug,
  Megaphone,
  MessageSquareText,
  RefreshCw,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { DemoPill } from "@/components/shared/demo";
import { LanguagePill } from "@/components/shared/language";
import { Logo } from "@/components/shared/logo";
import { Alert, EmptyState, LoadingScreen } from "@/components/ui/misc";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { TranslationKey } from "@/i18n";
import { formatSmartDateTime } from "@/lib/domain/time";
import { loadDemoPublishedUpdates } from "@/lib/issues/demo-store";
import type { SiteUpdate, SiteUpdateKind } from "@/lib/issues/types";

const KIND_TONES: Record<SiteUpdateKind, BadgeTone> = {
  fix: "success",
  improvement: "brand",
  new: "violet",
};

const KIND_LABEL_KEYS: Record<SiteUpdateKind, TranslationKey> = {
  fix: "issues.updateKind.fix",
  improvement: "issues.updateKind.improvement",
  new: "issues.updateKind.new",
};

interface UpdatesResponse {
  ok?: boolean;
  updates?: SiteUpdate[];
  error?: { message?: string };
}

/**
 * Public website updates feed. Neon mode reads published updates from
 * `/api/updates`; demo mode reads only this browser's published updates.
 */
export function UpdatesList() {
  const { t, lang, db, state } = useApp();
  const now = useNow(60_000);
  const tz = db?.institution.timezone ?? "Asia/Kolkata";
  const neon = state.backend === "neon";

  const [updates, setUpdates] = useState<SiteUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const refresh = useCallback(async () => {
    // Defer state updates to a microtask so the effect never triggers a synchronous cascade.
    await Promise.resolve();
    setLoadError(false);
    if (!neon) {
      try {
        const list = loadDemoPublishedUpdates();
        setUpdates(Array.isArray(list) ? list : []);
      } catch {
        setLoadError(true);
      } finally {
        setLoading(false);
      }
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/updates", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const body = (await response.json().catch(() => null)) as UpdatesResponse | null;
      if (!response.ok || !body?.ok || !Array.isArray(body.updates)) {
        setLoadError(true);
        return;
      }
      setUpdates(body.updates);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [neon]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const sorted = [...updates].sort((a, b) => {
    const at = new Date(a.publishedAt ?? a.createdAt).getTime();
    const bt = new Date(b.publishedAt ?? b.createdAt).getTime();
    return bt - at;
  });

  return (
    <div className="min-h-dvh bg-background" data-testid="updates-page">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-16 w-full max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <Link href="/" className="focus-ring rounded-xl" aria-label="HOSTELOS">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <LanguagePill />
            <DemoPill />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <Link
          href="/"
          className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-brand hover:bg-brand-50"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> {t("issues.backHome")}
        </Link>
        <div className="mt-2 flex items-start gap-3">
          <span
            className="mt-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"
            aria-hidden="true"
          >
            <Megaphone className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {t("issues.updatesTitle")}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
              {t("issues.updatesSubtitle")}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Button asChild variant="primary" size="md">
            <Link href="/report" data-testid="updates-report-link">
              <Bug aria-hidden="true" /> {t("issues.reportProblem")}
            </Link>
          </Button>
          <Button asChild variant="secondary" size="md">
            <Link href="/feedback" data-testid="updates-feedback-link">
              <MessageSquareText aria-hidden="true" /> {t("issues.feedbackLink")}
            </Link>
          </Button>
        </div>

        <div className="mt-5 space-y-4">
          {!neon ? (
            <Alert tone="warning" data-testid="updates-demo-hint">
              {t("issues.updatesDemoHint")}
            </Alert>
          ) : null}

          {loading ? (
            <LoadingScreen label={t("common.loading")} fullPage={false} />
          ) : loadError ? (
            <Alert tone="danger" data-testid="updates-error">
              <p>{t("issues.updatesLoadError")}</p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-2"
                onClick={() => void refresh()}
                data-testid="updates-retry"
              >
                <RefreshCw aria-hidden="true" /> {t("common.retry")}
              </Button>
            </Alert>
          ) : sorted.length === 0 ? (
            <div data-testid="updates-empty">
              <EmptyState icon={Megaphone} title={t("issues.updatesEmpty")} />
            </div>
          ) : (
            <div data-testid="updates-list" className="space-y-4">
              {sorted.map((update) => (
                <Card key={update.id} data-testid={`update-card-${update.id}`}>
                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={KIND_TONES[update.kind]}>{t(KIND_LABEL_KEYS[update.kind])}</Badge>
                      <span className="text-xs font-medium text-muted-foreground">
                        {formatSmartDateTime(update.publishedAt ?? update.createdAt, now, tz, lang)}
                      </span>
                      {update.issueReference ? (
                        <Badge tone="outline">
                          {t("issues.issueRef")}
                          <code className="font-mono">{update.issueReference}</code>
                        </Badge>
                      ) : null}
                    </div>
                    <h2 className="text-lg font-semibold leading-snug tracking-tight text-foreground">
                      {update.title}
                    </h2>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{update.body}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
