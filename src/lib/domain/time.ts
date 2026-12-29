import type { Language } from "./types";

/**
 * Time helpers. All timestamps in HOSTELOS are stored as ISO-8601 UTC strings
 * and rendered in the institution's configured timezone (default Asia/Kolkata).
 * No external date library: Intl gives us DST-safe offsets.
 */

const LOCALES: Record<Language, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
};

export function localeFor(lang: Language): string {
  return LOCALES[lang] ?? "en-IN";
}

function partsMap(date: Date, timeZone: string): Record<string, number> {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const out: Record<string, number> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = Number(part.value);
  }
  if (out.hour === 24) out.hour = 0;
  return out;
}

/** Offset of `timeZone` at `instant`, in milliseconds (east of UTC is positive). */
export function tzOffsetMs(instant: Date, timeZone: string): number {
  const ms = Math.floor(instant.getTime() / 1000) * 1000;
  const p = partsMap(new Date(ms), timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - ms;
}

/** Converts a wall-clock date (YYYY-MM-DD) + time (HH:mm) in `timeZone` to a UTC Date. */
export function zonedDateTimeToUtc(date: string, time: string, timeZone: string): Date | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const tm = /^(\d{2}):(\d{2})/.exec(time);
  if (!dm || !tm) return null;
  const year = Number(dm[1]);
  const month = Number(dm[2]);
  const day = Number(dm[3]);
  const hour = Number(tm[1]);
  const minute = Number(tm[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  // Validate calendar date didn't overflow (e.g., Feb 31).
  const check = new Date(wall);
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  const firstOffset = tzOffsetMs(new Date(wall), timeZone);
  let utc = wall - firstOffset;
  const secondOffset = tzOffsetMs(new Date(utc), timeZone);
  if (secondOffset !== firstOffset) utc = wall - secondOffset;
  return new Date(utc);
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function zonedParts(instant: Date | string, timeZone: string): ZonedParts {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  const p = partsMap(d, timeZone);
  return {
    year: p.year,
    month: p.month,
    day: p.day,
    hour: p.hour,
    minute: p.minute,
    second: p.second,
  };
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** YYYY-MM-DD of the instant in the timezone. */
export function dateKeyInTz(instant: Date | string, timeZone: string): string {
  const p = zonedParts(instant, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** HH:mm of the instant in the timezone. */
export function timeKeyInTz(instant: Date | string, timeZone: string): string {
  const p = zonedParts(instant, timeZone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Adds days to a YYYY-MM-DD calendar date (timezone independent). */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return dateKey;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** UTC instant of local midnight for the day containing `instant`. */
export function startOfZonedDayUtc(instant: Date | string, timeZone: string): Date {
  const key = dateKeyInTz(instant, timeZone);
  return zonedDateTimeToUtc(key, "00:00", timeZone) ?? new Date(0);
}

/** Exclusive end of the local day (next midnight) in UTC. */
export function endOfZonedDayUtc(instant: Date | string, timeZone: string): Date {
  return startOfZonedDayUtc(new Date(startOfZonedDayUtc(instant, timeZone).getTime() + 36 * 3600 * 1000), timeZone);
}

export function isSameZonedDay(a: string | Date, b: string | Date, timeZone: string): boolean {
  return dateKeyInTz(a, timeZone) === dateKeyInTz(b, timeZone);
}

export function isTodayInTz(instant: string | Date, now: string | Date, timeZone: string): boolean {
  return isSameZonedDay(instant, now, timeZone);
}

export function formatDateTime(
  iso: string | Date,
  timeZone: string,
  lang: Language = "en",
  opts: { year?: boolean; seconds?: boolean } = {},
): string {
  try {
    return new Intl.DateTimeFormat(localeFor(lang), {
      timeZone,
      day: "numeric",
      month: "short",
      year: opts.year === false ? undefined : "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: opts.seconds ? "2-digit" : undefined,
    }).format(new Date(iso));
  } catch {
    return String(iso);
  }
}

export function formatDate(
  iso: string | Date,
  timeZone: string,
  lang: Language = "en",
  opts: { year?: boolean; weekday?: boolean } = {},
): string {
  try {
    return new Intl.DateTimeFormat(localeFor(lang), {
      timeZone,
      day: "numeric",
      month: "short",
      year: opts.year === false ? undefined : "numeric",
      weekday: opts.weekday ? "short" : undefined,
    }).format(new Date(iso));
  } catch {
    return String(iso);
  }
}

export function formatTime(iso: string | Date, timeZone: string, lang: Language = "en"): string {
  try {
    return new Intl.DateTimeFormat(localeFor(lang), {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return String(iso);
  }
}

/** e.g. "Today, 8:30 pm" / "Tomorrow, 9:00 am" / "28 Dec, 8:30 pm". */
export function formatSmartDateTime(
  iso: string | Date,
  now: string | Date,
  timeZone: string,
  lang: Language = "en",
): string {
  const day = dateKeyInTz(iso, timeZone);
  const today = dateKeyInTz(now, timeZone);
  const time = formatTime(iso, timeZone, lang);
  if (day === today) return `${lang === "en" ? "Today" : formatDate(iso, timeZone, lang, { year: false })} · ${time}`;
  if (day === addDaysToDateKey(today, 1)) {
    return `${lang === "en" ? "Tomorrow" : formatDate(iso, timeZone, lang, { year: false })} · ${time}`;
  }
  if (day === addDaysToDateKey(today, -1)) {
    return `${lang === "en" ? "Yesterday" : formatDate(iso, timeZone, lang, { year: false })} · ${time}`;
  }
  return `${formatDate(iso, timeZone, lang, { year: false })} · ${time}`;
}

export function formatRelative(
  iso: string | Date,
  now: string | Date,
  lang: Language = "en",
): string {
  const then = new Date(iso).getTime();
  const current = new Date(now).getTime();
  const diffSec = Math.round((then - current) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(localeFor(lang), { numeric: "auto" });
  if (abs < 45) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

export function minutesBetween(fromIso: string, toIso: string): number {
  return Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000);
}

const DURATION_UNITS: Record<Language, { h: string; min: string }> = {
  en: { h: "h", min: "min" },
  te: { h: "గం", min: "నిమి" },
  hi: { h: "घं", min: "मिनट" },
};

/** Formats a duration in minutes, e.g. "2 h 10 min" (localized units for te/hi). */
export function formatDuration(minutes: number, lang: Language = "en"): string {
  const mins = Math.max(0, Math.round(minutes));
  const nf = new Intl.NumberFormat(localeFor(lang), { numberingSystem: "latn" });
  const units = DURATION_UNITS[lang] ?? DURATION_UNITS.en;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${nf.format(m)} ${units.min}`;
  if (m === 0) return `${nf.format(h)} ${units.h}`;
  return `${nf.format(h)} ${units.h} ${nf.format(m)} ${units.min}`;
}

/** Whole minutes `iso` is late relative to now (0 if not late). */
export function minutesLate(expectedReturnAt: string, now: string | Date): number {
  const diff = new Date(now).getTime() - new Date(expectedReturnAt).getTime();
  return diff > 0 ? Math.floor(diff / 60000) : 0;
}

export function addMinutes(iso: string | Date, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60000).toISOString();
}

export function isFutureIso(iso: string, now: string | Date): boolean {
  return new Date(iso).getTime() > new Date(now).getTime();
}
