"use client";

import { FlaskConical } from "lucide-react";
import { useApp } from "@/components/providers";
import { cn } from "@/lib/utils";

/** Always-visible marker so demo records are never mistaken for live data. */
export function DemoPill({ className }: { className?: string }) {
  const { t } = useApp();
  return (
    <span
      role="status"
      data-testid="demo-pill"
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-warning/40 bg-warning-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-warning",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
      {t("app.demoPill")}
    </span>
  );
}

/** Full-width honest notice for landing, auth and settings screens. */
export function DemoBanner({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { t } = useApp();
  return (
    <div
      role="note"
      data-testid="demo-banner"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border border-warning/35 bg-warning-50 text-foreground",
        compact ? "px-3 py-2 text-xs" : "px-4 py-3 text-sm",
        className,
      )}
    >
      <FlaskConical className={cn("mt-0.5 shrink-0 text-warning", compact ? "size-4" : "size-5")} aria-hidden="true" />
      <p className="leading-relaxed">
        <span className="font-bold uppercase tracking-wide text-warning">{t("app.demoPill")}</span>
        <span aria-hidden="true"> · </span>
        <span>{t("app.demoNotice")}</span>
      </p>
    </div>
  );
}
