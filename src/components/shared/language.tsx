"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Globe } from "lucide-react";
import { useApp } from "@/components/providers";
import { LANGUAGES, LANGUAGE_NAMES } from "@/i18n";
import type { Language } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

/** Inline three-way language picker (landing, login, preferences). */
export function LanguageButtons({
  className,
  size = "md",
  testIdPrefix = "lang",
  tone = "light",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  testIdPrefix?: string;
  tone?: "light" | "dark";
}) {
  const { lang, setLanguage, t } = useApp();
  return (
    <div
      role="group"
      aria-label={t("common.language")}
      className={cn(
        "inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border p-1",
        tone === "dark" ? "border-white/15 bg-white/10" : "border-border bg-surface-2",
        className,
      )}
    >
      {LANGUAGES.map((code: Language) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            data-testid={`${testIdPrefix}-${code}`}
            onClick={() => setLanguage(code)}
            className={cn(
              "focus-ring rounded-xl font-semibold transition-colors",
              size === "sm" ? "min-h-8 px-3 py-1 text-xs" : size === "lg" ? "min-h-12 px-4 py-2 text-base" : "min-h-10 px-3.5 py-1.5 text-sm",
              active
                ? tone === "dark"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "bg-surface text-foreground shadow-sm"
                : tone === "dark"
                  ? "text-white/80 hover:bg-white/10 hover:text-white"
                  : "text-muted-foreground hover:text-foreground",
            )}
          >
            {LANGUAGE_NAMES[code]}
          </button>
        );
      })}
    </div>
  );
}

/** Compact top-bar language dropdown (Radix DropdownMenu, keyboard accessible). */
export function LanguagePill({ className }: { className?: string }) {
  const { lang, setLanguage, t } = useApp();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          data-testid="language-pill"
          aria-label={`${t("common.language")}: ${LANGUAGE_NAMES[lang]}`}
          className={cn(
            "focus-ring inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-surface-2",
            className,
          )}
        >
          <Globe className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="max-w-20 truncate">{LANGUAGE_NAMES[lang]}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-[110] min-w-44 rounded-2xl border border-border bg-surface p-1.5 shadow-pop anim-scale-in"
        >
          <DropdownMenu.Label className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("common.language")}
          </DropdownMenu.Label>
          {LANGUAGES.map((code) => (
            <DropdownMenu.Item
              key={code}
              data-testid={`lang-option-${code}`}
              onSelect={() => setLanguage(code)}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground outline-none data-[highlighted]:bg-surface-2"
            >
              <span>{LANGUAGE_NAMES[code]}</span>
              {lang === code ? <Check className="size-4 text-brand" aria-hidden="true" /> : null}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
