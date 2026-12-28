"use client";

import { Volume2 } from "lucide-react";
import { useApp } from "@/components/providers";
import { Button, type ButtonProps } from "@/components/ui/button";

export function ReadAloudButton({
  text,
  label,
  iconOnly = false,
  className,
  testId,
  ...rest
}: {
  text: string;
  label?: string;
  iconOnly?: boolean;
  className?: string;
  testId?: string;
} & Pick<ButtonProps, "variant" | "size">) {
  const { t, readAloud, easyMode, toast } = useApp();
  const aria = label ?? t("common.readAloud");
  return (
    <Button
      type="button"
      variant={rest.variant ?? "secondary"}
      size={rest.size ?? (easyMode ? "easy" : "md")}
      className={className}
      data-testid={testId}
      aria-label={iconOnly ? aria : undefined}
      title={aria}
      onClick={() => {
        const result = readAloud(text);
        if (result !== "spoken") toast(t("prefs.voiceUnavailable"), "info");
      }}
    >
      <Volume2 aria-hidden="true" />
      {iconOnly ? null : <span>{aria}</span>}
    </Button>
  );
}
