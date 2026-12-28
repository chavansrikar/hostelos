import * as React from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/domain/types";

export type BadgeTone = Tone | "outline";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-border bg-surface-2 text-foreground",
  brand: "border-transparent bg-brand-50 text-brand-600",
  info: "border-info/25 bg-info-50 text-info",
  success: "border-success/25 bg-success-50 text-success-700",
  warning: "border-warning/30 bg-warning-50 text-warning",
  danger: "border-danger/30 bg-danger-50 text-danger",
  violet: "border-violet/25 bg-violet-50 text-violet",
  outline: "border-border-strong bg-transparent text-foreground",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  size?: "sm" | "md";
}

export function Badge({ className, tone = "neutral", size = "sm", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold leading-none",
        size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
        TONE_CLASSES[tone],
        className,
      )}
      {...props}
    />
  );
}

/** Small count pill for navigation and action tiles. */
export function CountBadge({
  count,
  className,
  tone = "brand",
  label,
}: {
  count: number;
  className?: string;
  tone?: "brand" | "danger" | "warning" | "neutral" | "success";
  label?: string;
}) {
  const toneCls =
    tone === "danger"
      ? "bg-danger text-white"
      : tone === "warning"
        ? "bg-warning text-white"
        : tone === "success"
          ? "bg-success-600 text-white"
          : tone === "neutral"
            ? "bg-surface-2 text-foreground border border-border"
            : "bg-brand text-white";
  return (
    <span
      className={cn(
        "tabular inline-flex min-w-7 items-center justify-center rounded-full px-2.5 py-1 text-sm font-bold leading-none",
        toneCls,
        className,
      )}
      aria-label={label}
    >
      {count}
    </span>
  );
}
