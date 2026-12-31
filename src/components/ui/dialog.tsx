"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useOptionalApp } from "@/components/providers";
import { cn } from "@/lib/utils";

export type ModalPlacement = "center" | "bottom" | "right";
export type ModalSize = "sm" | "md" | "lg" | "xl";

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
};

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  placement?: ModalPlacement;
  size?: ModalSize;
  hideClose?: boolean;
  testId?: string;
  icon?: React.ReactNode;
  /** Accessible label for the close button. */
  closeLabel?: string;
  className?: string;
}

/**
 * Accessible modal dialog built on Radix Dialog (focus trap, ESC, scroll lock,
 * focus restore). `bottom` renders a mobile bottom sheet; `right` a side sheet.
 */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  placement = "center",
  size = "md",
  hideClose = false,
  testId,
  icon,
  closeLabel,
  className,
}: ModalProps) {
  const app = useOptionalApp();
  const resolvedCloseLabel = closeLabel ?? app?.t("common.close") ?? "Close";
  const placementClass =
    placement === "center"
      ? cn(
          "fixed left-1/2 top-1/2 z-[100] max-h-[88dvh] w-[calc(100vw-1.5rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-border bg-surface p-5 shadow-pop anim-scale-in sm:p-6",
          SIZE_CLASSES[size],
        )
      : placement === "bottom"
        ? "fixed inset-x-0 bottom-0 z-[100] mx-auto max-h-[90dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl border border-b-0 border-border bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-pop anim-slide-up sm:p-6"
        : "fixed inset-y-0 right-0 z-[100] h-dvh w-[min(22rem,100vw)] overflow-y-auto rounded-l-3xl border-l border-border bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] shadow-pop anim-fade-in";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-[var(--overlay)] anim-fade-in" />
        <DialogPrimitive.Content
          className={cn(placementClass, className)}
          data-testid={testId}
          aria-describedby={description ? undefined : ""}
          {...(placement === "bottom" ? { "data-placement": "bottom" } : {})}
        >
          <div className="flex items-start gap-3 pr-9">
            {icon ? <div className="mt-0.5 shrink-0" aria-hidden="true">{icon}</div> : null}
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="text-lg font-semibold leading-snug tracking-tight text-foreground">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {description}
                </DialogPrimitive.Description>
              ) : null}
            </div>
          </div>
          {!hideClose ? (
            <DialogPrimitive.Close
              aria-label={resolvedCloseLabel}
              className="focus-ring absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
            >
              <X className="size-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          ) : null}
          {children ? <div className="mt-4">{children}</div> : null}
          {footer ? <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export { DialogPrimitive };
