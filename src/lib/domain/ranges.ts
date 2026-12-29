import {
  addDaysToDateKey,
  dateKeyInTz,
  formatDate,
  startOfZonedDayUtc,
  zonedDateTimeToUtc,
  zonedParts,
} from "./time";
import { translator, type TFunction } from "@/i18n";
import type { Language } from "./types";

/**
 * Timezone-aware reporting/analytics date ranges.
 *
 * Every range endpoint is computed from a calendar day in the institution's
 * timezone and converted to UTC instants ([from, to] inclusive of the whole
 * last local day). Presets are pure functions of `now`, so tests can inject it.
 */

export type RangePreset =
  | "today"
  | "yesterday"
  | "last7"
  | "last30"
  | "current_month"
  | "previous_month"
  | "semester"
  | "custom";

export const RANGE_PRESETS: RangePreset[] = [
  "today",
  "yesterday",
  "last7",
  "last30",
  "current_month",
  "previous_month",
  "semester",
  "custom",
];

export interface DateRange {
  preset: RangePreset;
  /** Inclusive start instant (local midnight of fromKey). */
  from: Date;
  /** Inclusive end instant (last millisecond of toKey). */
  to: Date;
  fromKey: string; // YYYY-MM-DD in institution timezone
  toKey: string; // YYYY-MM-DD in institution timezone
  label: string;
  /** Set on ranges produced by `previousRange` (comparison baseline). */
  previous?: boolean;
}

export interface CustomRangeInput {
  /** YYYY-MM-DD in institution timezone. */
  from?: string;
  /** YYYY-MM-DD in institution timezone. */
  to?: string;
}

const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDateKey(key: string | null | undefined): key is string {
  if (!key) return false;
  const m = KEY_RE.exec(key);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const probe = new Date(Date.UTC(y, mo - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function monthStartKey(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthEndKey(key: string): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  return `${y}-${pad(m)}-${pad(daysInMonth(y, m))}`;
}

function shiftMonthStart(key: string, deltaMonths: number): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7)) - 1 + deltaMonths;
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`;
}

function dayStartUtc(key: string, tz: string): Date {
  return zonedDateTimeToUtc(key, "00:00", tz) ?? startOfZonedDayUtc(`${key}T12:00:00Z`, tz);
}

function dayEndUtc(key: string, tz: string): Date {
  const nextStart = dayStartUtc(addDaysToDateKey(key, 1), tz);
  return new Date(nextStart.getTime() - 1);
}

export function formatRangeSpan(fromKey: string, toKey: string, tz: string, lang: Language = "en"): string {
  const fromDate = dayStartUtc(fromKey, tz);
  const toDate = dayStartUtc(toKey, tz);
  if (fromKey === toKey) return formatDate(fromDate, tz, lang);
  const sameYear = fromKey.slice(0, 4) === toKey.slice(0, 4);
  const fromLabel = formatDate(fromDate, tz, lang, { year: !sameYear });
  const toLabel = formatDate(toDate, tz, lang);
  return `${fromLabel} – ${toLabel}`;
}

function buildRange(
  preset: RangePreset,
  fromKey: string,
  toKey: string,
  tz: string,
  prefix: string,
  previous = false,
): DateRange {
  return {
    preset,
    from: dayStartUtc(fromKey, tz),
    to: dayEndUtc(toKey, tz),
    fromKey,
    toKey,
    label: prefix ? `${prefix} · ${formatRangeSpan(fromKey, toKey, tz)}` : formatRangeSpan(fromKey, toKey, tz),
    ...(previous ? { previous: true } : {}),
  };
}

function semesterBounds(now: Date, tz: string): { fromKey: string; toKey: string } {
  const { year, month } = zonedParts(now, tz);
  if (month >= 7) return { fromKey: `${year}-07-01`, toKey: `${year}-12-31` };
  return { fromKey: `${year}-01-01`, toKey: `${year}-06-30` };
}

export function resolveDateRange(
  preset: RangePreset,
  now: Date,
  tz: string,
  custom?: CustomRangeInput,
): DateRange {
  const todayKey = dateKeyInTz(now, tz);

  switch (preset) {
    case "today":
      return buildRange("today", todayKey, todayKey, tz, "Today");
    case "yesterday": {
      const key = addDaysToDateKey(todayKey, -1);
      return buildRange("yesterday", key, key, tz, "Yesterday");
    }
    case "last7":
      return buildRange("last7", addDaysToDateKey(todayKey, -6), todayKey, tz, "Last 7 days");
    case "last30":
      return buildRange("last30", addDaysToDateKey(todayKey, -29), todayKey, tz, "Last 30 days");
    case "current_month":
      return buildRange("current_month", monthStartKey(todayKey), todayKey, tz, "This month");
    case "previous_month": {
      const prevStart = shiftMonthStart(monthStartKey(todayKey), -1);
      return buildRange("previous_month", prevStart, monthEndKey(prevStart), tz, "Previous month");
    }
    case "semester": {
      const bounds = semesterBounds(now, tz);
      // Historical analytics: never include future days beyond today.
      const toKey = bounds.toKey > todayKey ? todayKey : bounds.toKey;
      return buildRange("semester", bounds.fromKey, toKey, tz, "Academic semester");
    }
    case "custom": {
      const a = isValidDateKey(custom?.from) ? custom!.from! : null;
      const b = isValidDateKey(custom?.to) ? custom!.to! : null;
      if (!a && !b) return buildRange("custom", todayKey, todayKey, tz, "Custom range");
      if (a && !b) return buildRange("custom", a, a, tz, "Custom range");
      if (!a && b) return buildRange("custom", b, b, tz, "Custom range");
      const [fromKey, toKey] = a! <= b! ? [a!, b!] : [b!, a!];
      return buildRange("custom", fromKey, toKey, tz, "Custom range");
    }
    default:
      return buildRange("today", todayKey, todayKey, tz, "Today");
  }
}

/**
 * The immediately preceding comparison period:
 *  - rolling windows shift back by their own length
 *  - calendar presets compare to the previous calendar month / semester
 *  - custom ranges compare to the preceding span of the same day count
 */
export function previousRange(range: DateRange, tz: string): DateRange {
  switch (range.preset) {
    case "today":
    case "yesterday": {
      const prevKey = addDaysToDateKey(range.fromKey, -1);
      return buildRange(range.preset, prevKey, prevKey, tz, "Previous period", true);
    }
    case "last7": {
      const toKey = addDaysToDateKey(range.fromKey, -1);
      const fromKey = addDaysToDateKey(toKey, -6);
      return buildRange(range.preset, fromKey, toKey, tz, "Previous period", true);
    }
    case "last30": {
      const toKey = addDaysToDateKey(range.fromKey, -1);
      const fromKey = addDaysToDateKey(toKey, -29);
      return buildRange(range.preset, fromKey, toKey, tz, "Previous period", true);
    }
    case "current_month":
    case "previous_month": {
      const prevStart = shiftMonthStart(monthStartKey(range.fromKey), -1);
      return buildRange(range.preset, prevStart, monthEndKey(prevStart), tz, "Previous period", true);
    }
    case "semester": {
      const year = Number(range.fromKey.slice(0, 4));
      const isOdd = Number(range.fromKey.slice(5, 7)) >= 7;
      const fromKey = isOdd ? `${year}-01-01` : `${year - 1}-07-01`;
      const toKey = isOdd ? `${year}-06-30` : `${year - 1}-12-31`;
      return buildRange(range.preset, fromKey, toKey, tz, "Previous period", true);
    }
    case "custom": {
      const fromDate = new Date(`${range.fromKey}T00:00:00Z`).getTime();
      const toDate = new Date(`${range.toKey}T00:00:00Z`).getTime();
      const spanDays = Math.max(1, Math.round((toDate - fromDate) / 86400000) + 1);
      const prevTo = addDaysToDateKey(range.fromKey, -1);
      const prevFrom = addDaysToDateKey(prevTo, -(spanDays - 1));
      return buildRange(range.preset, prevFrom, prevTo, tz, "Previous period", true);
    }
    default:
      return buildRange(range.preset, range.fromKey, range.toKey, tz, "Previous period", true);
  }
}

/**
 * Localized human label for a range. English keeps the prebuilt `range.label`
 * (preset prefix + span); te/hi translate the preset and format the span in
 * the selected language. Comparison ranges produced by `previousRange` use the
 * "Previous period" prefix instead of the preset name.
 */
export function formatRangeLabel(
  range: DateRange,
  tz: string,
  lang: Language = "en",
  t?: TFunction,
): string {
  if (lang === "en") return range.label;
  const tr = t ?? translator(lang);
  const span = formatRangeSpan(range.fromKey, range.toKey, tz, lang);
  const prefix = range.previous ? tr("range.previousPeriod") : tr(`range.${range.preset}`);
  return `${prefix} · ${span}`;
}

/** Every calendar date key (institution timezone) covered by a range, ascending. */
export function eachDateKeyInRange(range: Pick<DateRange, "fromKey" | "toKey">): string[] {
  const keys: string[] = [];
  if (range.fromKey > range.toKey) return keys;
  let key = range.fromKey;
  let guard = 0;
  while (key <= range.toKey && guard < 4000) {
    keys.push(key);
    key = addDaysToDateKey(key, 1);
    guard += 1;
  }
  return keys;
}
