import type { Language } from "@/lib/domain/types";
import { en, type TranslationKey } from "./en";
import { te } from "./te";
import { hi } from "./hi";

export type { TranslationKey } from "./en";
export { CRITICAL_KEYS } from "./en";

export const LANGUAGES: Language[] = ["en", "te", "hi"];

/** Endonyms shown in language selectors. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  te: "తెలుగు",
  hi: "हिंदी",
};

export const DICTIONARIES: Record<Language, Record<TranslationKey, string>> = { en, te, hi };

export type TranslationVars = Record<string, string | number>;

/**
 * Looks up a key in the selected language and interpolates `{name}` variables.
 * Falls back to English (then the key itself) if a translation is missing or empty.
 */
export function translate(lang: Language, key: TranslationKey, vars?: TranslationVars): string {
  const dict = DICTIONARIES[lang] ?? en;
  let text: string = dict[key] || en[key] || key;
  if (vars) {
    text = text.replace(/\{(\w+)\}/g, (match, name: string) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
    );
  }
  return text;
}

/** Shorthand factory bound to one language: `const t = translator(lang); t("common.cancel")`. */
export function translator(lang: Language) {
  return (key: TranslationKey, vars?: TranslationVars): string => translate(lang, key, vars);
}

export type TFunction = ReturnType<typeof translator>;

/** Type guard for arbitrary strings (URL params, stored prefs). */
export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "te" || value === "hi";
}

/** Converts a DomainError error code into a translated message key if known. */
const ERROR_KEYS: Record<string, TranslationKey> = {
  NOT_AUTHENTICATED: "error.NOT_AUTHENTICATED",
  FORBIDDEN: "error.FORBIDDEN",
  NOT_FOUND: "error.NOT_FOUND",
  VERSION_CONFLICT: "error.VERSION_CONFLICT",
  INVALID_TRANSITION: "error.INVALID_TRANSITION",
  DUPLICATE_ACTIVE_REQUEST: "error.DUPLICATE_ACTIVE_REQUEST",
  VALIDATION: "error.VALIDATION",
  GEOFENCE_REQUIRED: "error.GEOFENCE_REQUIRED",
  OUTSIDE_GEOFENCE: "error.OUTSIDE_GEOFENCE",
  LOW_ACCURACY: "error.LOW_ACCURACY",
  STALE_LOCATION: "error.STALE_LOCATION",
  INVALID_LOCATION: "error.INVALID_LOCATION",
  MANUAL_VERIFICATION_BLOCKED: "error.MANUAL_VERIFICATION_BLOCKED",
  REASON_REQUIRED: "error.REASON_REQUIRED",
  INTERNAL: "error.INTERNAL",
};

export function errorMessageKey(code: string | undefined): TranslationKey {
  return (code && ERROR_KEYS[code]) || "error.INTERNAL";
}

/** True when `key` exists in the English source dictionary (typed as TranslationKey). */
export function hasTranslationKey(key: string): key is TranslationKey {
  return Object.prototype.hasOwnProperty.call(en, key);
}

const ROLE_KEYS: Record<string, TranslationKey> = {
  super_admin: "role.super_admin",
  warden: "role.warden",
  student: "role.student",
  monitor: "role.monitor",
  system: "role.system",
};

/** Localized display label for an actor role; raw role string if unknown. */
export function roleLabel(role: string, t: TFunction): string {
  const key = ROLE_KEYS[role];
  return key ? t(key) : role;
}

/** Localized display label for an audit action code; raw code if unknown. */
export function auditActionLabel(action: string, t: TFunction): string {
  const key = `audit.action.${action}`;
  return hasTranslationKey(key) ? t(key) : action;
}

/** Localized display label for an audit entity type; raw type if unknown. */
export function auditEntityLabel(entityType: string, t: TFunction): string {
  const key = `audit.entity.${entityType}`;
  return hasTranslationKey(key) ? t(key) : entityType;
}

/** Localized reason category label; raw category if unknown. */
export function reasonLabel(category: string, t: TFunction): string {
  const key = `reason.${category}`;
  return hasTranslationKey(key) ? t(key) : category;
}

function codedLabel(prefix: string, code: string, t: TFunction): string {
  const key = `${prefix}.${code}`;
  return hasTranslationKey(key) ? t(key) : code;
}

/** Localized staff role label; raw role if unknown. */
export function staffRoleLabel(role: string, t: TFunction): string {
  return codedLabel("staff.role", role, t);
}

/** Localized canteen menu category label; raw category if unknown. */
export function canteenCategoryLabel(category: string, t: TFunction): string {
  return codedLabel("canteen.category", category, t);
}

/** Localized canteen order status label; raw status if unknown. */
export function canteenStatusLabel(status: string, t: TFunction): string {
  return codedLabel("canteen.status", status, t);
}

/** Localized print job status label; raw status if unknown. */
export function printStatusLabel(status: string, t: TFunction): string {
  return codedLabel("print.status", status, t);
}

/** Localized print colour mode label; raw mode if unknown. */
export function printColorLabel(mode: string, t: TFunction): string {
  return codedLabel("print.color", mode, t);
}

/** Localized print sides label; raw code if unknown. */
export function printSidesLabel(sides: string, t: TFunction): string {
  return codedLabel("print.sides", sides, t);
}

/** Localized watchtower level label; raw level if unknown. */
export function watchtowerLevelLabel(level: string, t: TFunction): string {
  return codedLabel("watchtower.level", level, t);
}

/** Localized hostel type label; raw type if unknown. */
export function hostelTypeLabel(type: string, t: TFunction): string {
  const key = `owner.hostels.type${type.charAt(0).toUpperCase()}${type.slice(1)}`;
  return hasTranslationKey(key) ? t(key) : type;
}

/**
 * Localized label for a distribution bucket. The same code (`family`, `safety`,
 * `not_specified`) means different things for reason categories, academic
 * sub-categories and emergency types, so callers state the context.
 */
export function distributionLabel(
  category: string,
  t: TFunction,
  context: "reason" | "subcategory" | "emergency" = "reason",
): string {
  if (context === "emergency") {
    const key = `student.emergency.type.${category}`;
    return hasTranslationKey(key) ? t(key) : category;
  }
  if (category === "not_specified") return t("report.row.notSpecified");
  const key = context === "reason" ? `reason.${category}` : `subcategory.${category}`;
  return hasTranslationKey(key) ? t(key) : category;
}
