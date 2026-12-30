import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ISSUE_CATEGORIES_BY_KIND,
  issueReference,
  type IssueCategory,
  type IssueKind,
} from "../types";
import { firstIssueError, issueSubmitSchema, issueUpdateSchema, siteUpdateSchema } from "../validation";
import { allowIssueSubmission, clientKeyFromRequest } from "../rate-limit";
import {
  addDemoIssue,
  deleteDemoUpdate,
  loadDemoIssues,
  loadDemoPublishedUpdates,
  loadDemoUpdates,
  saveDemoUpdate,
  updateDemoIssue,
} from "../demo-store";

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe("issue report types & schemas", () => {
  it("issueReference matches the SQL HOS-<first 8 hex> format", () => {
    expect(issueReference("12345678-90ab-4def-8234-567890abcdef")).toBe("HOS-12345678");
    expect(issueReference("ABCDEF01-0000-0000-0000-000000000000")).toBe("HOS-ABCDEF01");
  });

  it("validates a default issue submission", () => {
    const parsed = issueSubmitSchema.parse({
      title: "Exit button does nothing",
      description: "Tapping the exit request button does not open the form.",
    });
    expect(parsed.kind).toBe("issue");
    expect(parsed.category).toBe("bug");
    expect(parsed.severity).toBe("medium");
    expect(parsed.diagnostics).toEqual({});
  });

  it("accepts suggestion and feedback kinds with matching categories", () => {
    const suggestion = issueSubmitSchema.parse({
      kind: "suggestion",
      title: "Add dark mode",
      description: "A dark theme would be easier on the eyes at night.",
      category: "feature",
      severity: "low",
    });
    expect(suggestion.kind).toBe("suggestion");
    expect(suggestion.category).toBe("feature");

    const feedback = issueSubmitSchema.parse({
      kind: "feedback",
      title: "Warden easy mode is great",
      description: "The big buttons make approvals very quick.",
      category: "praise",
      severity: "low",
    });
    expect(feedback.kind).toBe("feedback");
    expect(feedback.category).toBe("praise");

    for (const kind of Object.keys(ISSUE_CATEGORIES_BY_KIND) as IssueKind[]) {
      for (const category of ISSUE_CATEGORIES_BY_KIND[kind]) {
        expect(
          issueSubmitSchema.safeParse({
            kind,
            title: "Valid title",
            description: "A valid description for this kind.",
            category: category as IssueCategory,
          }).success,
          `${kind}/${category}`,
        ).toBe(true);
      }
    }
  });

  it("rejects a category that does not match the kind", () => {
    const bad = issueSubmitSchema.safeParse({
      kind: "suggestion",
      title: "Valid title",
      description: "A suggestion should not be filed as a bug.",
      category: "bug",
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const first = firstIssueError(bad.error);
      expect(first.field).toBe("category");
      expect(first.message).toContain("category");
    }
  });

  it("rejects short fields, unknown kinds and oversized diagnostics", () => {
    expect(issueSubmitSchema.safeParse({ title: "ab", description: "long enough description" }).success).toBe(false);
    expect(issueSubmitSchema.safeParse({ title: "Valid title", description: "x" }).success).toBe(false);
    expect(
      issueSubmitSchema.safeParse({
        title: "Valid title",
        description: "long enough description",
        kind: "complaint",
        category: "bug",
      }).success,
    ).toBe(false);
    expect(
      issueSubmitSchema.safeParse({
        title: "Valid title",
        description: "long enough description",
        diagnostics: { blob: "x".repeat(7000) },
      }).success,
    ).toBe(false);
  });

  it("accepts, trims and limits the optional correction field", () => {
    const parsed = issueSubmitSchema.parse({
      title: "Exit button does nothing",
      description: "Tapping the exit request button does not open the form.",
      correction: "  The button now works after clearing the cache.  ",
    });
    expect(parsed.correction).toBe("The button now works after clearing the cache.");

    const blank = issueSubmitSchema.parse({
      title: "Exit button does nothing",
      description: "Tapping the exit request button does not open the form.",
      correction: "   ",
    });
    expect(blank.correction).toBeNull();

    const missing = issueSubmitSchema.parse({
      title: "Exit button does nothing",
      description: "Tapping the exit request button does not open the form.",
    });
    expect(missing.correction).toBeNull();

    const tooLong = issueSubmitSchema.safeParse({
      title: "Valid title",
      description: "long enough description",
      correction: "x".repeat(2001),
    });
    expect(tooLong.success).toBe(false);
    if (!tooLong.success) {
      expect(firstIssueError(tooLong.error).field).toBe("correction");
    }
  });

  it("validates triage updates and site updates", () => {
    expect(
      issueUpdateSchema.parse({ id: "12345678-90ab-4def-8234-567890abcdef", status: "triaged", note: "Checked" }),
    ).toMatchObject({ status: "triaged", note: "Checked" });
    expect(issueUpdateSchema.parse({ id: "12345678-90ab-4def-8234-567890abcdef", status: "open" }).note).toBeUndefined();
    expect(issueUpdateSchema.safeParse({ id: "not-a-uuid", status: "open" }).success).toBe(false);
    expect(issueUpdateSchema.safeParse({ id: "12345678-90ab-4def-8234-567890abcdef", status: "open", note: "x".repeat(1001) }).success).toBe(false);

    const draft = siteUpdateSchema.parse({
      title: "Faster dashboard",
      body: "Students now see their home screen faster.",
    });
    expect(draft).toMatchObject({ id: null, kind: "improvement", status: "draft", issueId: null });
    const published = siteUpdateSchema.parse({
      title: "Faster dashboard",
      body: "Students now see their home screen faster.",
      kind: "fix",
      status: "published",
      issueId: "12345678-90ab-4def-8234-567890abcdef",
    });
    expect(published.status).toBe("published");
    expect(published.issueId).toBe("12345678-90ab-4def-8234-567890abcdef");
    expect(siteUpdateSchema.safeParse({ title: "ab", body: "long enough body" }).success).toBe(false);
    expect(siteUpdateSchema.safeParse({ title: "Valid", body: "long enough body", issueId: "nope" }).success).toBe(false);
  });
});

describe("issue submission rate limiter", () => {
  it("allows up to the limit per key and resets after the window", () => {
    const key = "rate-test-key";
    expect(allowIssueSubmission(key, 2, 1000, 100)).toBe(true);
    expect(allowIssueSubmission(key, 2, 1000, 200)).toBe(true);
    expect(allowIssueSubmission(key, 2, 1000, 300)).toBe(false);
    expect(allowIssueSubmission(key, 2, 1000, 1300)).toBe(true);
    expect(allowIssueSubmission("other-key", 2, 1000, 1300)).toBe(true);
  });

  it("derives the client key from forwarded headers", () => {
    const forwarded = new Request("http://localhost/api/issues", {
      headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" },
    });
    expect(clientKeyFromRequest(forwarded)).toBe("203.0.113.9");
    const realIp = new Request("http://localhost/api/issues", { headers: { "x-real-ip": "198.51.100.7" } });
    expect(clientKeyFromRequest(realIp)).toBe("198.51.100.7");
    expect(clientKeyFromRequest(new Request("http://localhost/api/issues"))).toBe("local");
  });
});

describe("demo issue & update storage", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { localStorage: makeStorage() });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("adds, loads and triages demo reports with kind preserved", () => {
    const report = addDemoIssue(
      {
        kind: "suggestion",
        title: "Add dark mode",
        description: "A dark theme would help at night.",
        category: "feature",
        severity: "low",
        correction: "  The earlier note meant the warden console, not the owner dashboard.  ",
        reporterName: "Arjun Reddy",
        reporterRole: "student",
      },
      new Date("2026-12-29T08:00:00.000Z"),
    );
    expect(report.kind).toBe("suggestion");
    expect(report.correction).toBe("The earlier note meant the warden console, not the owner dashboard.");
    expect(report.reference).toMatch(/^HOS-[0-9A-F]{8}$/);
    expect(report.status).toBe("open");
    expect(report.createdAt).toBe("2026-12-29T08:00:00.000Z");
    expect(loadDemoIssues()).toHaveLength(1);

    const triaged = updateDemoIssue(report.id, "triaged", "Looking into it", new Date("2026-12-29T09:00:00.000Z"));
    expect(triaged?.status).toBe("triaged");
    expect(triaged?.resolutionNote).toBe("Looking into it");
    expect(triaged?.resolvedAt).toBeNull();

    const resolved = updateDemoIssue(report.id, "resolved", "Shipped", new Date("2026-12-29T10:00:00.000Z"));
    expect(resolved?.resolvedAt).toBe("2026-12-29T10:00:00.000Z");

    const reopened = updateDemoIssue(report.id, "open", "", new Date("2026-12-29T11:00:00.000Z"));
    expect(reopened?.resolvedAt).toBeNull();
    expect(reopened?.resolutionNote).toBeNull();
    expect(updateDemoIssue("00000000-0000-0000-0000-000000000000", "open", "x")).toBeNull();
  });

  it("normalizes legacy stored reports without a kind to issue", () => {
    window.localStorage.setItem(
      "hostelos.issues.v1",
      JSON.stringify([
        {
          id: "11111111-1111-1111-1111-111111111111",
          reference: "HOS-11111111",
          title: "Old report",
          description: "Stored before kinds existed.",
          category: "bug",
          severity: "medium",
          status: "open",
          reporterProfileId: null,
          reporterName: null,
          reporterEmail: null,
          reporterRole: null,
          pageUrl: null,
          userAgent: null,
          diagnostics: {},
          resolutionNote: null,
          resolvedAt: null,
          createdAt: "2026-12-28T00:00:00.000Z",
          updatedAt: "2026-12-28T00:00:00.000Z",
        },
      ]),
    );
    expect(loadDemoIssues()[0].kind).toBe("issue");
    expect(loadDemoIssues()[0].correction).toBeNull();
  });

  it("saves, publishes, links and deletes demo website updates", () => {
    const draft = saveDemoUpdate(
      {
        title: "Faster dashboard",
        body: "Students now see their home screen faster.",
        kind: "improvement",
        status: "draft",
      },
      new Date("2026-12-29T08:00:00.000Z"),
    );
    expect(draft.status).toBe("draft");
    expect(draft.publishedAt).toBeNull();
    expect(loadDemoPublishedUpdates()).toHaveLength(0);
    expect(loadDemoUpdates()).toHaveLength(1);

    const published = saveDemoUpdate(
      {
        id: draft.id,
        title: "Faster dashboard",
        body: "Students now see their home screen faster.",
        kind: "improvement",
        status: "published",
      },
      new Date("2026-12-29T09:00:00.000Z"),
    );
    expect(published.status).toBe("published");
    expect(published.publishedAt).toBe("2026-12-29T09:00:00.000Z");
    expect(published.createdAt).toBe("2026-12-29T08:00:00.000Z");
    expect(loadDemoPublishedUpdates()).toHaveLength(1);

    const report = addDemoIssue({
      title: "Dashboard is slow",
      description: "The student home screen takes a long time to load.",
      category: "performance",
      severity: "medium",
    });
    const linked = saveDemoUpdate({
      id: draft.id,
      title: "Faster dashboard",
      body: "Students now see their home screen faster.",
      kind: "fix",
      status: "published",
      issueId: report.id,
    });
    expect(linked.issueReference).toBe(report.reference);
    expect(deleteDemoUpdate(draft.id)).toBe(true);
    expect(deleteDemoUpdate(draft.id)).toBe(false);
    expect(loadDemoUpdates()).toHaveLength(0);
  });
});
