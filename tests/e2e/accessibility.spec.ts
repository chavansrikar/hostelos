import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { gotoReady, loginAsDemo } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function analyze(page: import("@playwright/test").Page) {
  return new AxeBuilder({ page }).withTags(TAGS).analyze();
}

function summarize(violations: Awaited<ReturnType<typeof analyze>>["violations"]) {
  return violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
  }));
}

test.describe("Accessibility (axe, WCAG 2.1 A/AA)", () => {
  for (const path of ["/", "/login", "/report", "/feedback", "/updates"]) {
    test(`public ${path} has no serious or critical violations`, async ({ page }) => {
      await gotoReady(page, path);
      const results = await analyze(page);
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      if (serious.length > 0) console.log(`[axe serious ${path}]`, JSON.stringify(summarize(serious), null, 2));
      expect(serious, `serious/critical axe violations on ${path}`).toEqual([]);
    });
  }

  test("owner pages have no serious or critical violations", async ({ page }) => {
    test.slow();
    await loginAsDemo(page, "owner");
    for (const path of ["/owner", "/owner/issues", "/owner/updates", "/owner/students"]) {
      await gotoReady(page, path);
      const results = await analyze(page);
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      if (serious.length > 0) console.log(`[axe serious ${path}]`, JSON.stringify(summarize(serious), null, 2));
      expect(serious, `serious/critical axe violations on ${path}`).toEqual([]);
    }
  });
});
