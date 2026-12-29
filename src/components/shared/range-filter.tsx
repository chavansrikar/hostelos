"use client";

import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { useApp } from "@/components/providers";
import { SelectField, TextField } from "@/components/ui/form";
import type { DateRange, RangePreset } from "@/lib/domain/ranges";
import { RANGE_PRESETS, formatRangeSpan, resolveDateRange } from "@/lib/domain/ranges";
import { dateKeyInTz } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

/**
 * Shared controlled state for owner date-range filters. Seeds the custom
 * from/to inputs with today's institution-local date when the user first
 * switches to "Custom".
 */
export function useRangeState(now: Date, tz: string, initial: RangePreset = "last7") {
  const [preset, setPreset] = useState<RangePreset>(initial);
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const range = resolveDateRange(preset, now, tz, { from: customFrom, to: customTo });
  const onPresetChange = (next: RangePreset) => {
    if (next === "custom" && !customFrom && !customTo) {
      const key = dateKeyInTz(now, tz);
      setCustomFrom(key);
      setCustomTo(key);
    }
    setPreset(next);
  };
  return {
    preset,
    onPresetChange,
    customFrom,
    customTo,
    onCustomFromChange: setCustomFrom,
    onCustomToChange: setCustomTo,
    range,
  };
}

/**
 * Controlled date-range filter shared by owner overview, analytics and reports.
 * The caller owns the preset + custom date state and resolves the DateRange.
 */
export function RangeFilter({
  preset,
  onPresetChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  range,
  tz,
  className,
}: {
  preset: RangePreset;
  onPresetChange: (preset: RangePreset) => void;
  customFrom: string;
  customTo: string;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  range: DateRange;
  tz: string;
  className?: string;
}) {
  const { t, lang } = useApp();
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-surface p-3.5 shadow-card sm:p-4",
        className,
      )}
      data-testid="range-filter"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:flex-wrap">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <SelectField
            id="range-preset"
            label={
              <span className="inline-flex items-center gap-1.5">
                <CalendarRange className="size-4 text-brand" aria-hidden="true" />
                {t("range.label")}
              </span>
            }
            value={preset}
            onChange={(e) => onPresetChange(e.target.value as RangePreset)}
            data-testid="range-preset"
          >
            {RANGE_PRESETS.map((p) => (
              <option key={p} value={p}>
                {t(`range.${p}`)}
              </option>
            ))}
          </SelectField>
        </div>
        {preset === "custom" ? (
          <>
            <div className="min-w-0 flex-1 sm:max-w-[11rem]">
              <TextField
                id="range-from"
                type="date"
                label={t("range.from")}
                value={customFrom}
                max={customTo || undefined}
                onChange={(e) => onCustomFromChange(e.target.value)}
                data-testid="range-from"
              />
            </div>
            <div className="min-w-0 flex-1 sm:max-w-[11rem]">
              <TextField
                id="range-to"
                type="date"
                label={t("range.to")}
                value={customTo}
                min={customFrom || undefined}
                onChange={(e) => onCustomToChange(e.target.value)}
                data-testid="range-to"
              />
            </div>
          </>
        ) : null}
        <p
          className="text-xs font-medium leading-relaxed text-muted-foreground sm:pb-3"
          data-testid="range-label"
        >
          <span className="font-semibold text-foreground">{t(`range.${preset}`)}</span>
          {" · "}
          {formatRangeSpan(range.fromKey, range.toKey, tz, lang)}
        </p>
      </div>
      {preset === "custom" ? (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("range.customHint")}</p>
      ) : null}
    </div>
  );
}
