"use client";

import { useApp } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { STATE_TONE, type ExitRequestState } from "@/lib/domain/workflow";
import { cn } from "@/lib/utils";

export function StatusBadge({
  state,
  short = false,
  size = "sm",
  className,
  testId,
}: {
  state: ExitRequestState;
  short?: boolean;
  size?: "sm" | "md";
  className?: string;
  testId?: string;
}) {
  const { t } = useApp();
  const label = short ? t(`stateShort.${state}`) : t(`state.${state}`);
  return (
    <Badge
      tone={STATE_TONE[state]}
      size={size}
      className={cn("whitespace-nowrap", className)}
      data-testid={testId ?? `status-${state}`}
      data-state={state}
    >
      {label}
    </Badge>
  );
}

export function ReasonBadge({ category, className }: { category: string; className?: string }) {
  const { t } = useApp();
  const key = `reason.${category}` as Parameters<typeof t>[0];
  return (
    <Badge tone="neutral" className={cn("whitespace-nowrap", className)}>
      {t(key)}
    </Badge>
  );
}
