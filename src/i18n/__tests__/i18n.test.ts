import { describe, expect, it } from "vitest";
import {
  CRITICAL_KEYS,
  DICTIONARIES,
  LANGUAGES,
  auditActionLabel,
  auditEntityLabel,
  distributionLabel,
  errorMessageKey,
  hasTranslationKey,
  hostelTypeLabel,
  reasonLabel,
  roleLabel,
  translator,
  translate,
} from "@/i18n";
import { en } from "@/i18n/en";
import { te } from "@/i18n/te";
import { hi } from "@/i18n/hi";

/**
 * Proper nouns / brand strings that are intentionally identical in every
 * language. Everything else must be genuinely translated in te and hi.
 */
const BRAND_ALLOWLIST = new Set([
  "app.name",
  "landing.nodeCode",
  "landing.nexusBrand",
  "landing.heroLanguages",
  "landing.previewNodeId",
]);

const placeholders = (value: string) =>
  Array.from(value.matchAll(/\{(\w+)\}/g))
    .map((m) => m[1])
    .sort()
    .join(",");

describe("i18n dictionaries (I18N-01, I18N-02)", () => {
  it("I18N-01 every key in en exists in te and hi with a non-empty value", () => {
    const keys = Object.keys(en) as (keyof typeof en)[];
    expect(keys.length).toBeGreaterThan(100);
    for (const lang of LANGUAGES) {
      const dict = DICTIONARIES[lang];
      for (const key of keys) {
        expect(typeof dict[key], `${lang}.${key}`).toBe("string");
        expect(dict[key].trim().length, `${lang}.${key} is empty`).toBeGreaterThan(0);
      }
    }
    // te/hi have no keys that are missing from en
    expect(Object.keys(te).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort());
  });

  it("I18N-02 critical keys are translated in te and hi (not English fallbacks)", () => {
    expect(CRITICAL_KEYS.length).toBeGreaterThan(80);
    for (const key of CRITICAL_KEYS) {
      expect(te[key], `te.${key} is identical to English`).not.toBe(en[key]);
      expect(hi[key], `hi.${key} is identical to English`).not.toBe(en[key]);
    }
  });

  it("has no duplicate critical keys", () => {
    expect(new Set(CRITICAL_KEYS).size).toBe(CRITICAL_KEYS.length);
  });

  it("interpolates variables and leaves unknown placeholders intact", () => {
    expect(translate("en", "warden.home.greeting", { name: "Lakshmi" })).toBe("Namaste, Lakshmi");
    expect(translate("te", "warden.home.greeting", { name: "లక్ష్మి" })).toContain("లక్ష్మి");
    expect(translate("hi", "student.home.outside", { time: "8:30 pm" })).toContain("8:30 pm");
    expect(translate("en", "warden.home.greeting")).toContain("{name}");
    expect(translator("en")("common.cancel")).toBe("Cancel");
  });

  it("I18N-03 every non-brand key differs from English in te and hi", () => {
    // Guards against English fallbacks leaking into owner/report/alert/insight copy.
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      if (BRAND_ALLOWLIST.has(key)) continue;
      expect(te[key], `te.${key} is still English`).not.toBe(en[key]);
      expect(hi[key], `hi.${key} is still English`).not.toBe(en[key]);
    }
  });

  it("I18N-04 interpolation placeholders match across all languages", () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      const expected = placeholders(en[key]);
      expect(placeholders(te[key]), `te.${key}`).toBe(expected);
      expect(placeholders(hi[key]), `hi.${key}`).toBe(expected);
    }
  });

  it("covers glossary terms from ACCESSIBILITY_GUIDELINES", () => {
    expect(te["warden.goingOut.approve"]).toBe("బయటకు వెళ్లడానికి అనుమతి ఇవ్వండి");
    expect(hi["warden.goingOut.approve"]).toBe("बाहर जाने की अनुमति दें");
    expect(te["warden.home.tileGoingOut"]).toBe("బయటకు వెళ్లే విద్యార్థులు");
    expect(hi["warden.home.tileGoingOut"]).toBe("बाहर जा रहे छात्र");
    expect(te["student.detail.confirmReturn"]).toBe("నేను తిరిగి వచ్చాను");
    expect(hi["student.detail.confirmReturn"]).toBe("मैं लौट आया/आई हूँ");
  });
});

describe("i18n helpers", () => {
  const tTe = translator("te");
  const tHi = translator("hi");

  it("hasTranslationKey checks the English source dictionary", () => {
    expect(hasTranslationKey("common.save")).toBe(true);
    expect(hasTranslationKey("audit.action.request.submit")).toBe(true);
    expect(hasTranslationKey("does.not.exist")).toBe(false);
  });

  it("roleLabel translates known roles and preserves unknown values", () => {
    expect(roleLabel("super_admin", tTe)).toBe(tTe("role.super_admin"));
    expect(roleLabel("system", tHi)).toBe(tHi("role.system"));
    expect(roleLabel("warden", translator("en"))).toBe("Warden");
    expect(roleLabel("custom_role", tTe)).toBe("custom_role");
  });

  it("auditActionLabel / auditEntityLabel translate known codes and preserve raw codes", () => {
    expect(auditActionLabel("request.submit", tTe)).toBe(tTe("audit.action.request.submit"));
    expect(auditActionLabel("request.submit", tTe)).not.toBe("request.submit");
    expect(auditEntityLabel("exit_request", tHi)).toBe(tHi("audit.entity.exit_request"));
    expect(auditActionLabel("unknown.action", tTe)).toBe("unknown.action");
    expect(auditEntityLabel("unknown_entity", tHi)).toBe("unknown_entity");
  });

  it("reasonLabel / hostelTypeLabel / distributionLabel map coded values per context", () => {
    expect(reasonLabel("academic", tTe)).toBe(tTe("reason.academic"));
    expect(reasonLabel("mystery", tTe)).toBe("mystery");
    expect(hostelTypeLabel("boys", tTe)).toBe(tTe("owner.hostels.typeBoys"));
    expect(hostelTypeLabel("pg", tHi)).toBe(tHi("owner.hostels.typePg"));
    expect(hostelTypeLabel("unknown", tTe)).toBe("unknown");
    // The same code means different things per context.
    expect(distributionLabel("medical", tTe, "emergency")).toBe(tTe("student.emergency.type.medical"));
    expect(distributionLabel("family", tTe, "reason")).toBe(tTe("reason.family"));
    expect(distributionLabel("classes", tTe, "subcategory")).toBe(tTe("subcategory.classes"));
    expect(distributionLabel("not_specified", tHi, "reason")).toBe(tHi("report.row.notSpecified"));
    expect(distributionLabel("unknown_code", tHi, "emergency")).toBe("unknown_code");
  });

  it("errorMessageKey maps known codes and falls back to INTERNAL", () => {
    expect(errorMessageKey("FORBIDDEN")).toBe("error.FORBIDDEN");
    expect(errorMessageKey("OUTSIDE_GEOFENCE")).toBe("error.OUTSIDE_GEOFENCE");
    expect(errorMessageKey("NOT_A_REAL_CODE")).toBe("error.INTERNAL");
    expect(errorMessageKey(undefined)).toBe("error.INTERNAL");
  });
});
