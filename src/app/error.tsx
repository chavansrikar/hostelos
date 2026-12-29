"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, Bug, RotateCcw } from "lucide-react";
import { useOptionalApp } from "@/components/providers";
import { Logo } from "@/components/shared/logo";
import { en, type TranslationKey } from "@/i18n/en";

/**
 * Route-level error boundary. Unexpected render/runtime errors show a calm
 * recovery screen with a direct link to the public report form pre-filled
 * with the page and error digest (never passwords or private data).
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const app = useOptionalApp();
  const pathname = usePathname();

  const t = (key: TranslationKey, vars?: Record<string, string | number>): string => {
    if (app) return app.t(key, vars);
    let text: string = en[key] ?? key;
    if (vars) {
      text = text.replace(/\{(\w+)\}/g, (match, name: string) =>
        Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
      );
    }
    return text;
  };

  useEffect(() => {
    console.error("HOSTELOS page error:", error);
  }, [error]);

  const page = pathname || "/";
  const detailParts = [
    error.digest ? `digest=${error.digest}` : null,
    error.message ? `message=${error.message}` : null,
  ].filter((part): part is string => Boolean(part));
  const params = new URLSearchParams({
    category: "error",
    source: "error-boundary",
    page,
    title: t("issues.errorBoundaryTitle"),
  });
  if (detailParts.length > 0) params.set("details", detailParts.join(" | ").slice(0, 600));
  const reportHref = `/report?${params.toString()}`;

  return (
    <div
      className="flex min-h-dvh items-center justify-center bg-background px-4 py-10"
      data-testid="error-boundary"
    >
      <div className="w-full max-w-lg rounded-3xl border border-border bg-surface p-6 shadow-pop sm:p-8">
        <Logo />
        <span
          className="mt-6 inline-flex size-12 items-center justify-center rounded-2xl bg-danger-50 text-danger"
          aria-hidden="true"
        >
          <AlertTriangle className="size-6" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">
          {t("issues.errorBoundaryTitle")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("issues.errorBoundaryBody")}</p>
        {error.digest ? (
          <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 font-mono text-xs text-muted-foreground">
            {error.digest}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reset}
            data-testid="error-retry"
            className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-600"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            {t("issues.retry")}
          </button>
          <Link
            href={reportHref}
            data-testid="error-report-link"
            className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:bg-surface-2"
          >
            <Bug className="size-4" aria-hidden="true" />
            {t("issues.errorBoundaryReport")}
          </Link>
          <Link
            href="/"
            className="focus-ring inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-brand hover:bg-brand-50"
          >
            {t("issues.backHome")}
          </Link>
        </div>
      </div>
    </div>
  );
}
