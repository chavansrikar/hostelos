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
