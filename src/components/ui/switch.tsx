"use client";

import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export interface SwitchProps extends React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  id?: string;
}

/** Radix switch with an integrated label + description row (used in settings / preferences). */
export function Switch({ className, label, description, id, ...props }: SwitchProps) {
  const autoId = React.useId();
  const switchId = id ?? autoId;
  const descId = description ? `${switchId}-desc` : undefined;
  const control = (
    <SwitchPrimitive.Root
      id={switchId}
      aria-describedby={descId}
      className={cn(
        "focus-ring relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-border-strong transition-colors data-[state=checked]:bg-brand disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block h-6 w-6 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-6 data-[state=unchecked]:translate-x-0.5" />
    </SwitchPrimitive.Root>
  );

  if (!label && !description) return control;

  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0 flex-1">
        {label ? (
          <label htmlFor={switchId} className="block cursor-pointer text-base font-semibold leading-snug text-foreground">
            {label}
          </label>
        ) : null}
        {description ? (
          <p id={descId} className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {control}
    </div>
  );
}
