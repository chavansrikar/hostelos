"use client";

import * as React from "react";
import { CheckCircle2, Info, Loader2, TriangleAlert, type LucideIcon } from "lucide-react";
import { useOptionalApp } from "@/components/providers";
import { cn, initials } from "@/lib/utils";
import type { Tone } from "@/lib/domain/types";

// ── Spinner / loading screen ────────────────────────────────────────────────

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm text-muted-foreground", className)} role="status">
      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      {label ? <span>{label}</span> : null}
    </span>
  );
}

export function LoadingScreen({ label, fullPage = true }: { label?: string; fullPage?: boolean }) {
  const app = useOptionalApp();
  const resolvedLabel = label ?? app?.t("common.loading") ?? "Loading…";
  return (
    <div
      className={cn("flex items-center justify-center", fullPage ? "min-h-dvh bg-background" : "min-h-[40vh]")}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <span className="flex size-12 items-center justify-center rounded-2xl border border-border bg-surface shadow-card">
          <Loader2 className="size-6 animate-spin text-brand" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium">{resolvedLabel}</p>
      </div>
    </div>
  );
}

// ── Alert ──────────────────────────────────────────────────────────────────

const ALERT_STYLES: Record<"info" | "success" | "warning" | "danger", { box: string; icon: LucideIcon }> = {
  info: { box: "border-info/25 bg-info-50 text-foreground", icon: Info },
  success: { box: "border-success/25 bg-success-50 text-foreground", icon: CheckCircle2 },
  warning: { box: "border-warning/35 bg-warning-50 text-foreground", icon: TriangleAlert },
  danger: { box: "border-danger/35 bg-danger-50 text-foreground", icon: TriangleAlert },
};

export interface AlertProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  tone?: "info" | "success" | "warning" | "danger";
  title?: React.ReactNode;
  icon?: LucideIcon;
}

export function Alert({ tone = "info", title, icon, className, children, ...props }: AlertProps) {
  const style = ALERT_STYLES[tone];
  const Icon = icon ?? style.icon;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed", style.box, className)}
      {...props}
    >
      <Icon
        className={cn(
          "mt-0.5 size-5 shrink-0",
          tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : "text-info",
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold leading-snug">{title}</p> : null}
        {children ? <div className={cn(title ? "mt-0.5" : undefined, "leading-relaxed text-foreground/90")}>{children}</div> : null}
      </div>
    </div>
  );
}

// ── Empty state ─────────────────────────────────────────────────────────────

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong bg-surface px-6 py-10 text-center shadow-card",
        className,
      )}
    >
      {Icon ? (
        <div
          className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand ring-1 ring-border"
          aria-hidden="true"
        >
          <Icon className="size-6" />
        </div>
      ) : null}
      <p className="font-display text-base font-semibold text-foreground">{title}</p>
      {description ? <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

// ── Avatar ──────────────────────────────────────────────────────────────────

const AVATAR_TONES = [
  "bg-brand-50 text-brand-600",
  "bg-violet-50 text-violet",
  "bg-success-50 text-success-700",
  "bg-warning-50 text-warning",
  "bg-info-50 text-info",
];

export function Avatar({
  name,
  src,
  size = "md",
  className,
}: {
  name: string | null | undefined;
  /** Optional uploaded profile photo data URL. Falls back to initials when absent. */
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const text = initials(name);
  let hash = 0;
  for (const ch of name ?? "") hash = (hash * 31 + ch.charCodeAt(0)) % 9973;
  const tone = AVATAR_TONES[hash % AVATAR_TONES.length];
  const sizeCls =
    size === "xs"
      ? "size-7 text-[11px]"
      : size === "sm"
        ? "size-9 text-xs"
        : size === "lg"
          ? "size-14 text-lg"
          : "size-10 text-sm";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold ring-1 ring-border",
        sizeCls,
        !src && tone,
        className,
      )}
    >
      {src ? (
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        text
      )}
    </span>
  );
}

// ── Stat card ───────────────────────────────────────────────────────────────

const STAT_ICON_TONES: Record<Tone, string> = {
  neutral: "bg-surface-2 text-foreground",
  brand: "bg-brand-50 text-brand",
  info: "bg-info-50 text-info",
  success: "bg-success-50 text-success",
  warning: "bg-warning-50 text-warning",
  danger: "bg-danger-50 text-danger",
  violet: "bg-violet-50 text-violet",
};

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  variant = "default",
  className,
  testId,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  variant?: "default" | "compact";
  className?: string;
  testId?: string;
}) {
  const compact = variant === "compact";
  return (
    <div
      className={cn(
        "hos-stat rounded-2xl border border-border p-4 shadow-card sm:p-5",
        compact && "p-3.5 sm:p-3.5",
        className,
      )}
      data-tone={tone}
      data-testid={testId}
    >
      <div className="flex items-start justify-between gap-3">
        <p
          className={cn(
            "font-medium leading-snug text-muted-foreground",
            compact ? "text-xs" : "text-sm",
          )}
        >
          {label}
        </p>
        {Icon ? (
          <span
            className={cn(
              "flex shrink-0 items-center justify-center rounded-xl",
              compact ? "size-8" : "size-10",
              STAT_ICON_TONES[tone],
            )}
            aria-hidden="true"
          >
            <Icon className={compact ? "size-4" : "size-[19px]"} />
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "font-display tabular mt-2 font-semibold leading-none tracking-tight text-foreground",
          compact ? "text-2xl" : "text-4xl",
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

// ── Page header ─────────────────────────────────────────────────────────────

export function PageHeader({
  title,
  description,
  actions,
  className,
  titleId,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  titleId?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-4", className)}>
      <div className="min-w-0 max-w-3xl">
        <h1
          id={titleId}
          className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-[2rem] sm:leading-tight"
        >
          {title}
        </h1>
        {description ? <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

// ── Segmented control ───────────────────────────────────────────────────────

export interface SegmentOption<T extends string> {
  value: T;
  label: React.ReactNode;
  testId?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  size = "md",
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-border bg-surface-2 p-1", className)}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            data-testid={opt.testId}
            onClick={() => onChange(opt.value)}
            className={cn(
              "focus-ring rounded-lg font-semibold transition-colors",
              size === "sm" ? "min-h-8 px-3 py-1 text-xs" : "min-h-10 px-3.5 py-1.5 text-sm",
              active
                ? "bg-surface text-foreground shadow-sm ring-1 ring-border"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
