import { describe, expect, it } from "vitest";
import { generateDemoDb } from "@/lib/data/seed";
import { translator } from "@/i18n";
import { computeAlerts, getTrendSeries } from "../analytics";
import { buildOwnerIntelligence, formatDelta } from "../insights";
import { formatDuration, formatSmartDateTime } from "../time";
import {
  formatRangeLabel,
  formatRangeSpan,
  previousRange,
  resolveDateRange,
} from "../ranges";
import { buildGenericReport, genericReportToCsv } from "../reports";
import type { DemoDb } from "../types";

const NOW = new Date("2026-12-28T10:00:00.000Z"); // 15:30 IST
const TZ = "Asia/Kolkata";
const TE_SCRIPT = /[\u0C00-\u0C7F]/;
const HI_SCRIPT = /[\u0900-\u097F]/;

function fresh(): DemoDb {
  return structuredClone(generateDemoDb(NOW));
}

describe("localized domain output (te/hi)", () => {
  it("formatDuration localizes units while keeping Latin digits", () => {
    expect(formatDuration(130)).toBe("2 h 10 min");
    expect(formatDuration(130, "te")).toContain("గం");
    expect(formatDuration(130, "te")).toContain("నిమి");
    expect(formatDuration(130, "hi")).toContain("घं");
    expect(formatDuration(130, "hi")).toContain("मिनट");
    expect(formatDuration(130, "te")).not.toContain("min");
    expect(formatDuration(130, "hi")).not.toContain("min");
  });

  it("formatSmartDateTime / trend labels render localized month names in te/hi", () => {
    const en = formatSmartDateTime(NOW.toISOString(), NOW, TZ, "en");
    const te = formatSmartDateTime(NOW.toISOString(), NOW, TZ, "te");
    const hi = formatSmartDateTime(NOW.toISOString(), NOW, TZ, "hi");
    expect(te).not.toBe(en);
    expect(hi).not.toBe(en);
    expect(te).toMatch(TE_SCRIPT);
    expect(hi).toMatch(HI_SCRIPT);

    const db = fresh();
    const enTrend = getTrendSeries(db, NOW, 7, undefined, "en");
    const teTrend = getTrendSeries(db, NOW, 7, undefined, "te");
    expect(teTrend).toHaveLength(enTrend.length);
    expect(teTrend.map((p) => p.label)).not.toEqual(enTrend.map((p) => p.label));
    expect(teTrend.some((p) => TE_SCRIPT.test(p.label))).toBe(true);
  });

  it("formatDelta localizes comparison copy", () => {
    const up = { current: 12, previous: 8, deltaPct: 50 };
    const en = formatDelta(up);
    const te = formatDelta(up, translator("te"));
    const hi = formatDelta(up, translator("hi"));
    expect(en).toBe("+50% vs previous period (was 8)");
    expect(te).not.toBe(en);
    expect(hi).not.toBe(en);
    expect(te).toMatch(TE_SCRIPT);
    expect(hi).toMatch(HI_SCRIPT);
    expect(te).toContain("50");
    expect(hi).toContain("8");
  });

  it("date range spans and labels localize preset names and digit formatting", () => {
    const enSpan = formatRangeSpan("2026-12-05", "2026-12-10", TZ);
    const teSpan = formatRangeSpan("2026-12-05", "2026-12-10", TZ, "te");
    const hiSpan = formatRangeSpan("2026-12-05", "2026-12-10", TZ, "hi");
    expect(enSpan).toContain("–");
    expect(teSpan).not.toBe(enSpan);
    expect(hiSpan).not.toBe(enSpan);
    expect(teSpan).toMatch(TE_SCRIPT);
    expect(hiSpan).toMatch(HI_SCRIPT);

    const range = resolveDateRange("last7", NOW, TZ);
    const enLabel = formatRangeLabel(range, TZ, "en");
    const teLabel = formatRangeLabel(range, TZ, "te");
    const hiLabel = formatRangeLabel(range, TZ, "hi");
    expect(enLabel).toBe(range.label);
    expect(teLabel).not.toBe(enLabel);
    expect(hiLabel).not.toBe(enLabel);
    expect(teLabel).toMatch(TE_SCRIPT);
    expect(hiLabel).toMatch(HI_SCRIPT);

    const prev = previousRange(range, TZ);
    const prevHi = formatRangeLabel(prev, TZ, "hi");
    expect(prevHi).toContain(translator("hi")("range.previousPeriod"));
  });

  it("computeAlerts localizes titles and details", () => {
    const db = fresh();
    const en = computeAlerts(db, NOW);
    const te = computeAlerts(db, NOW, translator("te"), "te");
    const hi = computeAlerts(db, NOW, translator("hi"), "hi");
    expect(en.length).toBeGreaterThan(0);
    expect(te).toHaveLength(en.length);
    expect(hi).toHaveLength(en.length);
    expect(te[0].title).not.toBe(en[0].title);
    expect(hi[0].title).not.toBe(en[0].title);
    expect(te.some((a) => TE_SCRIPT.test(a.title))).toBe(true);
    expect(hi.some((a) => HI_SCRIPT.test(a.title))).toBe(true);
    // Domestic ordering and identifiers are language-independent.
    expect(te.map((a) => a.kind)).toEqual(en.map((a) => a.kind));
    expect(te.map((a) => a.tone)).toEqual(en.map((a) => a.tone));
  });

  it("buildOwnerIntelligence localizes insight copy while preserving structure", () => {
    const db = fresh();
    const range = resolveDateRange("last7", NOW, TZ);
    const en = buildOwnerIntelligence(db, range, NOW);
    const te = buildOwnerIntelligence(db, range, NOW, undefined, translator("te"), "te");
    const hi = buildOwnerIntelligence(db, range, NOW, undefined, translator("hi"), "hi");
    expect(te.insights.length).toBe(en.insights.length);
    expect(hi.insights.length).toBe(en.insights.length);
    expect(te.insights.length).toBeGreaterThanOrEqual(8);
    expect(te.insights.map((i) => i.id)).toEqual(en.insights.map((i) => i.id));
    expect(te.insights.map((i) => i.title)).not.toEqual(en.insights.map((i) => i.title));
    expect(hi.insights.map((i) => i.title)).not.toEqual(en.insights.map((i) => i.title));
    expect(te.insights.some((i) => TE_SCRIPT.test(i.title))).toBe(true);
    expect(hi.insights.some((i) => HI_SCRIPT.test(i.title))).toBe(true);
    // Every localized insight still carries its numeric evidence.
    for (const insight of [...te.insights, ...hi.insights]) {
      expect(`${insight.title} ${insight.detail}`).toMatch(/\d/);
    }
    // Comparison labels and range labels are localized too.
    expect(te.comparisons[0].label).not.toBe(en.comparisons[0].label);
    expect(hi.comparisons[0].label).not.toBe(en.comparisons[0].label);
    expect(formatRangeLabel(te.range, TZ, "te")).not.toBe(formatRangeLabel(en.range, TZ, "en"));
    expect(formatRangeLabel(hi.range, TZ, "hi")).not.toBe(formatRangeLabel(en.range, TZ, "en"));
    // No risk/ranking language leaks in.
    expect(JSON.stringify(te)).not.toMatch(/risk score|suspect|accus|punish|rank/i);
  });

  it("buildGenericReport localizes titles, columns, observations and CSV headers", () => {
    const db = fresh();
    const range = resolveDateRange("last7", NOW, TZ);
    const en = buildGenericReport(db, { kind: "daily", range, now: NOW });
    const te = buildGenericReport(db, {
      kind: "daily",
      range,
      now: NOW,
      t: translator("te"),
      lang: "te",
    });
    const hi = buildGenericReport(db, {
      kind: "daily",
      range,
      now: NOW,
      t: translator("hi"),
      lang: "hi",
    });
    expect(te.title).not.toBe(en.title);
    expect(te.title).toMatch(TE_SCRIPT);
    expect(hi.title).toMatch(HI_SCRIPT);
    expect(te.rangeLabel).not.toBe(en.rangeLabel);
    expect(te.columns.map((c) => c.label)).not.toEqual(en.columns.map((c) => c.label));
    expect(te.observations.length).toBeGreaterThanOrEqual(5);
    expect(te.observations).not.toEqual(en.observations);
    expect(te.observations.some((o) => TE_SCRIPT.test(o))).toBe(true);
    expect(hi.observations.some((o) => HI_SCRIPT.test(o))).toBe(true);

    const teCsvHeader = genericReportToCsv(te).split("\n")[0];
    expect(teCsvHeader).toContain(te.columns[0].label);
    expect(teCsvHeader).not.toBe(genericReportToCsv(en).split("\n")[0]);
  });
});
