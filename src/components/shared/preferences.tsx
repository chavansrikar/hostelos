"use client";

import { useState } from "react";
import { Accessibility, Languages, SunMoon } from "lucide-react";
import { useApp } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { SegmentedControl } from "@/components/ui/misc";
import { LANGUAGE_NAMES, LANGUAGES } from "@/i18n";
import type { Language, WardenMode } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

/**
 * Accessibility & language settings shared by every experience.
 * Changes persist immediately to user_preferences (demo localStorage / Supabase).
 */
export function PreferencesPanel({ className }: { className?: string }) {
  const { t, lang, setLanguage, prefs, updatePrefs, profile, theme, setTheme } = useApp();
  const isWarden = profile?.role === "warden";

  return (
    <div className={cn("space-y-5", className)}>
      <section aria-labelledby="pref-language-heading">
        <h3 id="pref-language-heading" className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Languages className="size-4 text-brand" aria-hidden="true" />
          {t("prefs.language")}
        </h3>
        <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-labelledby="pref-language-heading">
          {LANGUAGES.map((code: Language) => {
            const active = lang === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                data-testid={`pref-lang-${code}`}
                lang={code}
                onClick={() => setLanguage(code)}
                className={cn(
                  "focus-ring min-h-12 rounded-xl border-2 px-3 py-2 text-base font-semibold transition-colors",
                  active
                    ? "border-brand bg-brand-50 text-brand-600"
                    : "border-border bg-surface text-foreground hover:border-border-strong hover:bg-surface-2",
                )}
              >
                {LANGUAGE_NAMES[code]}
              </button>
            );
          })}
        </div>
      </section>


      <section aria-labelledby="pref-theme-heading">
        <h3 id="pref-theme-heading" className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <SunMoon className="size-4 text-brand" aria-hidden="true" />
          {t("theme.label")}
        </h3>
        <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-labelledby="pref-theme-heading">
          {(["light", "dark"] as const).map((mode) => {
            const active = theme === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                data-testid={`pref-theme-${mode}`}
                onClick={() => setTheme(mode)}
                className={cn(
                  "focus-ring min-h-12 rounded-xl border-2 px-3 py-2 text-base font-semibold transition-colors",
                  active
                    ? "border-brand bg-brand-50 text-brand-600"
                    : "border-border bg-surface text-foreground hover:border-border-strong hover:bg-surface-2",
                )}
              >
                {mode === "light" ? t("theme.light") : t("theme.dark")}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("theme.hint")}</p>
      </section>

      {isWarden ? (
        <section aria-labelledby="pref-mode-heading">
          <h3 id="pref-mode-heading" className="text-sm font-semibold text-foreground">
            {t("prefs.mode")}
          </h3>
          <div className="mt-2">
            <SegmentedControl<WardenMode>
              ariaLabel={t("prefs.mode")}
              value={prefs.wardenMode}
              onChange={(mode) => updatePrefs({ wardenMode: mode })}
              options={[
                { value: "easy", label: t("prefs.easy"), testId: "pref-mode-easy" },
                { value: "advanced", label: t("prefs.advanced"), testId: "pref-mode-advanced" },
              ]}
              className="w-full"
            />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {prefs.wardenMode === "easy" ? t("prefs.easyHint") : t("prefs.advancedHint")}
          </p>
        </section>
      ) : null}

      <section className="divide-y divide-border rounded-2xl border border-border bg-surface px-4" aria-label={t("prefs.title")}>
        <Switch
          id="pref-large-text"
          data-testid="pref-large-text"
          label={t("prefs.largeText")}
          description={t("prefs.largeTextHint")}
          checked={prefs.largeText}
          onCheckedChange={(checked) => updatePrefs({ largeText: checked })}
        />
        <Switch
          id="pref-high-contrast"
          data-testid="pref-high-contrast"
          label={t("prefs.highContrast")}
          description={t("prefs.highContrastHint")}
          checked={prefs.highContrast}
          onCheckedChange={(checked) => updatePrefs({ highContrast: checked })}
        />
        <Switch
          id="pref-reduced-motion"
          data-testid="pref-reduced-motion"
          label={t("prefs.reducedMotion")}
          description={t("prefs.reducedMotionHint")}
          checked={prefs.reducedMotion}
          onCheckedChange={(checked) => updatePrefs({ reducedMotion: checked })}
        />
        <Switch
          id="pref-voice-guidance"
          data-testid="pref-voice-guidance"
          label={t("prefs.voiceGuidance")}
          description={t("prefs.voiceGuidanceHint")}
          checked={prefs.voiceGuidance}
          onCheckedChange={(checked) => updatePrefs({ voiceGuidance: checked })}
        />
        <Switch
          id="pref-audio-feedback"
          data-testid="pref-audio-feedback"
          label={t("prefs.audioFeedback")}
          description={t("prefs.audioFeedbackHint")}
          checked={prefs.audioFeedback}
          onCheckedChange={(checked) => updatePrefs({ audioFeedback: checked })}
        />
      </section>
      <p className="text-xs leading-relaxed text-muted-foreground">{t("prefs.subtitle")}</p>
    </div>
  );
}

/** Top-bar button that opens the preferences dialog. */
export function PreferencesDialogButton({ className }: { className?: string }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        size="icon"
        aria-label={t("prefs.open")}
        title={t("prefs.open")}
        data-testid="open-preferences"
        className={className}
        onClick={() => setOpen(true)}
      >
        <Accessibility aria-hidden="true" />
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={t("prefs.title")}
        description={t("prefs.subtitle")}
        size="lg"
        testId="preferences-dialog"
        closeLabel={t("common.close")}
        icon={
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Accessibility className="size-5" aria-hidden="true" />
          </span>
        }
      >
        <PreferencesPanel />
      </Modal>
    </>
  );
}
