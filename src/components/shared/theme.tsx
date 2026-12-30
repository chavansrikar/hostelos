"use client";

import { Moon, Sun } from "lucide-react";
import { useApp } from "@/components/providers";
import { cn } from "@/lib/utils";

/**
 * Day / night appearance toggle. The light ACE campus theme is the default;
 * choosing night mode persists in `localStorage` (`hostelos.theme.v1`) and is
 * restored before first paint by the bootstrap script in `layout.tsx`.
 */
export function ThemeToggle({
  className,
  tone = "surface",
}: {
  className?: string;
  tone?: "surface" | "onDark";
}) {
  const { t, theme, toggleTheme } = useApp();
  const dark = theme === "dark";
  const label = dark ? t("theme.switchToLight") : t("theme.switchToDark");
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={dark}
      title={label}
      data-testid="theme-toggle"
      data-theme-state={theme}
      className={cn(
        "focus-ring inline-flex size-10 shrink-0 items-center justify-center rounded-full border shadow-sm transition-colors",
        tone === "onDark"
          ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
          : "border-border bg-surface text-foreground hover:bg-surface-2",
        className,
      )}
    >
      {dark ? <Sun className="size-[18px]" aria-hidden="true" /> : <Moon className="size-[18px]" aria-hidden="true" />}
    </button>
  );
}
