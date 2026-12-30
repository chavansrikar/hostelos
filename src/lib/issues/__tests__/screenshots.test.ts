import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clampNormalizedCoordinate,
  createCommentAnnotation,
  createLineAnnotation,
  createPinAnnotation,
  projectIssueStatusView,
  withScreenshot,
} from "../screenshot";
import { issueKindTone, issueSeverityTone, issueStatusTone } from "../presentation";
import {
  firstIssueError,
  issueFollowupSchema,
  issueScreenshotDeleteSchema,
  issueScreenshotSchema,
  issueStatusQuerySchema,
  issueSubmitSchema,
} from "../validation";
import {
  addDemoFollowup,
  addDemoIssue,
  deleteDemoIssueScreenshot,
  findDemoIssueByReference,
  loadDemoIssues,
  updateDemoIssue,
} from "../demo-store";
import {
  MAX_SCREENSHOT_ANNOTATIONS,
  MAX_SCREENSHOT_COMMENT_CHARS,
  MAX_SCREENSHOT_DATA_URL_CHARS,
  type IssueScreenshot,
} from "../types";

function makeStorage(quota: () => number = () => Infinity) {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > quota()) throw new Error("QuotaExceededError");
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

function tinyScreenshot(overrides: Partial<IssueScreenshot> = {}): IssueScreenshot {
  return {
    imageData: "data:image/jpeg;base64,AAAA",
    width: 1280,
    height: 720,
    annotations: [],
    ...overrides,
  };
}

function pngDataUrl(payloadLength: number): string {
  return `data:image/png;base64,${"A".repeat(payloadLength)}`;
}

describe("issue screenshot & follow-up validation", () => {
  it("accepts a valid annotated screenshot", () => {
    const parsed = issueScreenshotSchema.parse({
      imageData: "data:image/jpeg;base64,AAAA",
      width: 1280,
      height: 720,
      annotations: [
        { id: "a1", kind: "arrow", x: 0.1, y: 0.2, x2: 0.5, y2: 0.6 },
        { id: "a2", kind: "pin", x: 0.3, y: 0.4 },
        { id: "a3", kind: "circle", x: 0.2, y: 0.2, x2: 0.6, y2: 0.5 },
        { id: "a4", kind: "comment", x: 0.8, y: 0.1, text: "Button overlaps the label" },
      ],
    });
    expect(parsed.annotations).toHaveLength(4);
    expect(parsed.annotations[3].text).toBe("Button overlaps the label");
  });

  it("rejects bad image formats, oversized payloads and invalid dimensions", () => {
    expect(
      issueScreenshotSchema.safeParse({ imageData: "data:image/gif;base64,AAAA", width: 10, height: 10 }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({ imageData: "https://example.com/x.png", width: 10, height: 10 }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({
        imageData: `data:image/png;base64,${"A".repeat(MAX_SCREENSHOT_DATA_URL_CHARS)}`,
        width: 10,
        height: 10,
      }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({ imageData: "data:image/png;base64,AAAA", width: 0, height: 10 }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({ imageData: "data:image/png;base64,AAAA", width: 10, height: 10001 })
        .success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({ imageData: "data:image/png;base64,AAAA", width: 10.5, height: 10 })
        .success,
    ).toBe(false);
  });

  it("requires endpoints for arrows/circles, text for comments and in-range coordinates", () => {
    const base = { imageData: "data:image/png;base64,AAAA", width: 100, height: 100 };
    expect(
      issueScreenshotSchema.safeParse({ ...base, annotations: [{ id: "a", kind: "arrow", x: 0.2, y: 0.2 }] })
        .success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({
        ...base,
        annotations: [{ id: "a", kind: "arrow", x: 0.2, y: 0.2, x2: 0.4 }],
      }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({
        ...base,
        annotations: [{ id: "a", kind: "circle", x: 0.2, y: 0.2, x2: 0.4, y2: 0.6 }],
      }).success,
    ).toBe(true);
    expect(
      issueScreenshotSchema.safeParse({ ...base, annotations: [{ id: "a", kind: "comment", x: 0.2, y: 0.2 }] })
        .success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({
        ...base,
        annotations: [{ id: "a", kind: "comment", x: 0.2, y: 0.2, text: "   " }],
      }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({
        ...base,
        annotations: [{ id: "a", kind: "comment", x: 0.2, y: 0.2, text: "x".repeat(MAX_SCREENSHOT_COMMENT_CHARS + 1) }],
      }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({ ...base, annotations: [{ id: "a", kind: "pin", x: 1.2, y: 0.2 }] }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({ ...base, annotations: [{ id: "a", kind: "pin", x: 0.2, y: -0.1 }] }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({ ...base, annotations: [{ id: "", kind: "pin", x: 0.2, y: 0.2 }] }).success,
    ).toBe(false);
    expect(
      issueScreenshotSchema.safeParse({
        ...base,
        annotations: [{ id: "a", kind: "diamond", x: 0.2, y: 0.2 }],
      }).success,
    ).toBe(false);
  });

  it("caps the number of annotations at the shared limit", () => {
    const annotations = Array.from({ length: MAX_SCREENSHOT_ANNOTATIONS }, (_, index) => ({
      id: `p-${index}`,
      kind: "pin" as const,
      x: 0.5,
      y: 0.5,
    }));
    const base = { imageData: "data:image/png;base64,AAAA", width: 100, height: 100 };
    expect(issueScreenshotSchema.safeParse({ ...base, annotations }).success).toBe(true);
    expect(
      issueScreenshotSchema.safeParse({
        ...base,
        annotations: [...annotations, { id: "extra", kind: "pin", x: 0.5, y: 0.5 }],
      }).success,
    ).toBe(false);
  });

  it("normalizes nullish screenshots to null and flags screenshot errors on path[0]", () => {
    const withoutScreenshot = issueSubmitSchema.parse({
      title: "Exit button does nothing",
      description: "Tapping the exit request button does not open the form.",
    });
    expect(withoutScreenshot.screenshot).toBeNull();

    const withScreenshot = issueSubmitSchema.parse({
      title: "Exit button does nothing",
      description: "Tapping the exit request button does not open the form.",
      screenshot: tinyScreenshot({
        annotations: [{ id: "p1", kind: "pin", x: 0.5, y: 0.5 }],
      }),
    });
    expect(withScreenshot.screenshot?.annotations).toHaveLength(1);

    const invalid = issueSubmitSchema.safeParse({
      title: "Exit button does nothing",
      description: "Tapping the exit request button does not open the form.",
      screenshot: tinyScreenshot({
        annotations: [{ id: "c1", kind: "comment", x: 0.5, y: 0.5, text: "" }],
      }),
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues[0].path[0]).toBe("screenshot");
      expect(firstIssueError(invalid.error).field).toBe("screenshot");
    }
  });

  it("normalizes and validates status references", () => {
    expect(issueStatusQuerySchema.parse({ reference: "  hos-1a2b3c4d " }).reference).toBe("HOS-1A2B3C4D");
    expect(issueStatusQuerySchema.safeParse({ reference: "HOS-123" }).success).toBe(false);
    expect(issueStatusQuerySchema.safeParse({ reference: "HOS-GGGGGGGG" }).success).toBe(false);
    expect(issueStatusQuerySchema.safeParse({ reference: "" }).success).toBe(false);
  });

  it("validates follow-ups (kind, trim, length) and screenshot delete ids", () => {
    const parsed = issueFollowupSchema.parse({
      reference: "hos-1a2b3c4d",
      body: "  The fix works now, thank you.  ",
    });
    expect(parsed.reference).toBe("HOS-1A2B3C4D");
    expect(parsed.kind).toBe("feedback");
    expect(parsed.body).toBe("The fix works now, thank you.");

    expect(issueFollowupSchema.safeParse({ reference: "HOS-1A2B3C4D", body: "ok" }).success).toBe(false);
    expect(
      issueFollowupSchema.safeParse({ reference: "HOS-1A2B3C4D", kind: "bug", body: "Valid body text" }).success,
    ).toBe(false);
    expect(
      issueFollowupSchema.safeParse({
        reference: "HOS-1A2B3C4D",
        kind: "suggestion",
        body: "x".repeat(1201),
      }).success,
    ).toBe(false);

    expect(issueScreenshotDeleteSchema.safeParse({ issueId: "11111111-1111-4111-8111-111111111111" }).success).toBe(
      true,
    );
    expect(issueScreenshotDeleteSchema.safeParse({ issueId: "not-a-uuid" }).success).toBe(false);
  });
});

describe("issue screenshot pure helpers", () => {
  it("clamps normalized coordinates and handles non-finite input", () => {
    expect(clampNormalizedCoordinate(-0.5)).toBe(0);
    expect(clampNormalizedCoordinate(1.5)).toBe(1);
    expect(clampNormalizedCoordinate(0.42)).toBe(0.42);
    expect(clampNormalizedCoordinate(Number.NaN)).toBe(0);
    expect(clampNormalizedCoordinate(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampNormalizedCoordinate(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it("builds pin, line and comment annotations with clamped coordinates", () => {
    expect(createPinAnnotation(0.25, 1.4, "pin-1")).toEqual({ id: "pin-1", kind: "pin", x: 0.25, y: 1 });
    expect(createPinAnnotation(-1, 0.5)).toMatchObject({ kind: "pin", x: 0, y: 0.5 });

    expect(createLineAnnotation("arrow", 0.1, 0.2, 0.9, 1.2, "arrow-1")).toEqual({
      id: "arrow-1",
      kind: "arrow",
      x: 0.1,
      y: 0.2,
      x2: 0.9,
      y2: 1,
    });
    expect(createLineAnnotation("circle", 0.4, 0.4, 0.6, 0.7, "circle-1")).toMatchObject({
      id: "circle-1",
      kind: "circle",
      x2: 0.6,
      y2: 0.7,
    });

    expect(createCommentAnnotation(0.5, 0.5, "  Overlapping label  ", "comment-1")).toEqual({
      id: "comment-1",
      kind: "comment",
      x: 0.5,
      y: 0.5,
      text: "Overlapping label",
    });
  });

  it("replaces annotations immutably via withScreenshot", () => {
    const original = tinyScreenshot();
    const next = withScreenshot(original, [createPinAnnotation(0.5, 0.5, "p1")]);
    expect(next).not.toBe(original);
    expect(original.annotations).toHaveLength(0);
    expect(next.annotations).toHaveLength(1);
    expect(next.imageData).toBe(original.imageData);
    expect(next.width).toBe(original.width);
  });

  it("projects a public-safe status view without reporter identity or diagnostics", () => {
    const report = {
      id: "11111111-1111-4111-8111-111111111111",
      reference: "HOS-11111111",
      kind: "issue" as const,
      title: "Exit button does nothing",
      description: "Tapping the exit button does not open the form.",
      category: "bug" as const,
      severity: "high" as const,
      status: "open" as const,
      reporterProfileId: "p-1",
      reporterName: "Arjun Reddy",
      reporterEmail: "arjun@example.com",
      reporterRole: "student",
      pageUrl: "/student/new",
      correction: "Only on mobile.",
      userAgent: "TestAgent/1.0",
      diagnostics: { viewport: "360x740" },
      resolutionNote: null,
      resolvedAt: null,
      createdAt: "2026-12-29T08:00:00.000Z",
      updatedAt: "2026-12-29T08:00:00.000Z",
      screenshot: tinyScreenshot(),
      followups: [],
    };
    const view = projectIssueStatusView(report);
    expect(view).toMatchObject({
      reference: "HOS-11111111",
      title: "Exit button does nothing",
      correction: "Only on mobile.",
      screenshot: report.screenshot,
      followups: [],
    });
    expect("id" in view).toBe(false);
    expect("reporterProfileId" in view).toBe(false);
    expect("reporterName" in view).toBe(false);
    expect("reporterEmail" in view).toBe(false);
    expect("reporterRole" in view).toBe(false);
    expect("userAgent" in view).toBe(false);
    expect("diagnostics" in view).toBe(false);
    expect("pageUrl" in view).toBe(false);
  });

  it("maps badge tones consistently for severity, status and kind", () => {
    expect(issueSeverityTone("critical")).toBe("danger");
    expect(issueSeverityTone("high")).toBe("warning");
    expect(issueSeverityTone("medium")).toBe("info");
    expect(issueSeverityTone("low")).toBe("neutral");
    expect(issueStatusTone("open")).toBe("warning");
    expect(issueStatusTone("triaged")).toBe("info");
    expect(issueStatusTone("resolved")).toBe("success");
    expect(issueStatusTone("closed")).toBe("neutral");
    expect(issueKindTone("issue")).toBe("warning");
    expect(issueKindTone("suggestion")).toBe("brand");
    expect(issueKindTone("feedback")).toBe("violet");
  });
});

describe("demo issue screenshots & follow-ups", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { localStorage: makeStorage() });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stores the screenshot on creation and finds reports case-insensitively", () => {
    const report = addDemoIssue(
      {
        title: "Layout overlaps on mobile",
        description: "The submit button overlaps the label at 360px.",
        category: "bug",
        severity: "medium",
        screenshot: tinyScreenshot({
          annotations: [{ id: "c1", kind: "comment", x: 0.5, y: 0.5, text: "Overlap" }],
        }),
      },
      new Date("2026-12-29T08:00:00.000Z"),
    );
    expect(report.screenshot?.imageData).toBe("data:image/jpeg;base64,AAAA");
    expect(report.screenshot?.createdAt).toBe("2026-12-29T08:00:00.000Z");
    expect(report.screenshot?.updatedAt).toBe("2026-12-29T08:00:00.000Z");
    expect(report.followups).toEqual([]);

    expect(findDemoIssueByReference(report.reference.toLowerCase())?.id).toBe(report.id);
    expect(findDemoIssueByReference(`  ${report.reference}  `)?.id).toBe(report.id);
    expect(findDemoIssueByReference("HOS-00000000")).toBeNull();
    expect(findDemoIssueByReference("   ")).toBeNull();
  });

  it("normalizes legacy or malformed screenshot and follow-up data", () => {
    window.localStorage.setItem(
      "hostelos.issues.v1",
      JSON.stringify([
        {
          id: "11111111-1111-1111-1111-111111111111",
          reference: "HOS-11111111",
          title: "Legacy report",
          description: "Stored before screenshots existed.",
          category: "bug",
          severity: "medium",
          status: "open",
          createdAt: "2026-12-28T00:00:00.000Z",
          updatedAt: "2026-12-28T00:00:00.000Z",
        },
        {
          id: "22222222-2222-2222-2222-222222222222",
          reference: "HOS-22222222",
          title: "Corrupt report",
          description: "Has a bad screenshot and mixed follow-ups.",
          category: "bug",
          severity: "medium",
          status: "resolved",
          screenshot: { imageData: 42 },
          followups: [
            { id: "f1", kind: "feedback", body: "Works now", createdAt: "2026-12-29T00:00:00.000Z" },
            { id: "f2", kind: "unknown", body: "Dropped", createdAt: "2026-12-29T00:00:00.000Z" },
            { id: "f3", body: "Missing kind" },
            null,
          ],
        },
      ]),
    );
    const issues = loadDemoIssues();
    expect(issues[0].screenshot).toBeNull();
    expect(issues[0].followups).toEqual([]);
    expect(issues[1].screenshot).toBeNull();
    expect(issues[1].followups).toHaveLength(1);
    expect(issues[1].followups[0].id).toBe("f1");
  });

  it("adds follow-ups only after resolution, preserving author snapshot and order", () => {
    const report = addDemoIssue(
      {
        title: "Button does nothing",
        description: "The button is not responding on mobile.",
        category: "bug",
        severity: "medium",
      },
      new Date("2026-12-29T08:00:00.000Z"),
    );

    expect(addDemoFollowup(report.reference, "feedback", "Too short", null).ok).toBe(false);
    const invalidKind = addDemoFollowup(report.reference, "bug" as never, "A valid message", null);
    expect(invalidKind).toEqual({ ok: false, reason: "invalid" });

    expect(addDemoFollowup("HOS-00000000", "feedback", "A valid message", null)).toEqual({
      ok: false,
      reason: "notFound",
    });
    expect(addDemoFollowup(report.reference, "feedback", "A valid message", null)).toEqual({
      ok: false,
      reason: "notResolved",
    });

    updateDemoIssue(report.id, "resolved", "Fixed in the latest update.", new Date("2026-12-29T09:00:00.000Z"));
    const first = addDemoFollowup(
      report.reference.toLowerCase(),
      "feedback",
      "  The fix works on my phone.  ",
      { profileId: "p-stu-001", name: "Arjun Reddy", role: "student" },
      new Date("2026-12-29T10:00:00.000Z"),
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.followup).toMatchObject({
      kind: "feedback",
      body: "The fix works on my phone.",
      authorProfileId: "p-stu-001",
      authorName: "Arjun Reddy",
      authorRole: "student",
      createdAt: "2026-12-29T10:00:00.000Z",
    });
    expect(first.issue.followups).toHaveLength(1);

    const second = addDemoFollowup(
      report.reference,
      "suggestion",
      "Consider adding a confirmation toast too.",
      null,
      new Date("2026-12-29T11:00:00.000Z"),
    );
    expect(second.ok).toBe(true);
    const stored = findDemoIssueByReference(report.reference);
    expect(stored?.followups.map((followup) => followup.kind)).toEqual(["feedback", "suggestion"]);
    expect(stored?.followups[1]).toMatchObject({
      authorProfileId: null,
      authorName: null,
      authorRole: null,
    });

    updateDemoIssue(report.id, "closed", undefined, new Date("2026-12-29T12:00:00.000Z"));
    expect(addDemoFollowup(report.reference, "feedback", "Still works after close.", null).ok).toBe(true);
  });

  it("deletes a screenshot only when resolved/closed and keeps follow-ups", () => {
    const report = addDemoIssue(
      {
        title: "Overlapping layout",
        description: "The header overlaps the card on small screens.",
        category: "bug",
        severity: "low",
        screenshot: tinyScreenshot(),
      },
      new Date("2026-12-29T08:00:00.000Z"),
    );

    expect(deleteDemoIssueScreenshot("00000000-0000-0000-0000-000000000000")).toEqual({
      ok: false,
      reason: "notFound",
    });
    expect(deleteDemoIssueScreenshot(report.id)).toEqual({ ok: false, reason: "notResolved" });

    updateDemoIssue(report.id, "resolved", "Adjusted spacing.", new Date("2026-12-29T09:00:00.000Z"));
    addDemoFollowup(report.reference, "feedback", "Looks good now.", null, new Date("2026-12-29T10:00:00.000Z"));

    const deleted = deleteDemoIssueScreenshot(report.id);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.issue.screenshot).toBeNull();
    expect(deleted.issue.followups).toHaveLength(1);
    const stored = findDemoIssueByReference(report.reference);
    expect(stored?.screenshot).toBeNull();
    expect(stored?.followups).toHaveLength(1);

    expect(deleteDemoIssueScreenshot(report.id)).toEqual({ ok: false, reason: "noScreenshot" });
  });

  it("degrades storage on quota errors: drops older screenshots, then all screenshots", () => {
    let quota = Number.POSITIVE_INFINITY;
    vi.stubGlobal("window", { localStorage: makeStorage(() => quota) });

    const older = addDemoIssue(
      {
        title: "Older report with a big screenshot",
        description: "First report saved when storage had plenty of room.",
        category: "bug",
        severity: "medium",
        screenshot: tinyScreenshot({ imageData: pngDataUrl(4000) }),
      },
      new Date("2026-12-29T08:00:00.000Z"),
    );
    const olderLength = JSON.stringify(loadDemoIssues()).length;
    // Room for one big screenshot plus a small one, but not two big screenshots.
    quota = olderLength + 300;

    const newer = addDemoIssue(
      {
        title: "Newer report with a small screenshot",
        description: "Second report triggers the quota fallback.",
        category: "bug",
        severity: "medium",
        screenshot: tinyScreenshot(),
      },
      new Date("2026-12-29T09:00:00.000Z"),
    );
    const afterFallback = loadDemoIssues();
    expect(afterFallback[0].id).toBe(newer.id);
    expect(afterFallback[0].screenshot?.imageData).toBe("data:image/jpeg;base64,AAAA");
    expect(afterFallback[1].id).toBe(older.id);
    expect(afterFallback[1].screenshot).toBeNull();

    // Now block every write: the report still returns in memory and storage is untouched.
    const beforeBlocked = JSON.stringify(loadDemoIssues());
    quota = 10;
    const blocked = addDemoIssue(
      {
        title: "Report when storage is full",
        description: "This should still return even if persistence fails.",
        category: "bug",
        severity: "low",
        screenshot: tinyScreenshot(),
      },
      new Date("2026-12-29T10:00:00.000Z"),
    );
    expect(blocked.screenshot).not.toBeNull();
    expect(JSON.stringify(loadDemoIssues())).toBe(beforeBlocked);
  });
});
