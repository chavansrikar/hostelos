import { describe, expect, it } from "vitest";
import { CRITICAL_KEYS, DICTIONARIES, LANGUAGES, translator, translate } from "@/i18n";
import { en } from "@/i18n/en";
import { te } from "@/i18n/te";
import { hi } from "@/i18n/hi";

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

  it("covers glossary terms from ACCESSIBILITY_GUIDELINES", () => {
    expect(te["warden.goingOut.approve"]).toBe("బయటకు వెళ్లడానికి అనుమతి ఇవ్వండి");
    expect(hi["warden.goingOut.approve"]).toBe("बाहर जाने की अनुमति दें");
    expect(te["warden.home.tileGoingOut"]).toBe("బయటకు వెళ్లే విద్యార్థులు");
    expect(hi["warden.home.tileGoingOut"]).toBe("बाहर जा रहे छात्र");
    expect(te["student.detail.confirmReturn"]).toBe("నేను తిరిగి వచ్చాను");
    expect(hi["student.detail.confirmReturn"]).toBe("मैं लौट आया/आई हूँ");
  });
});
