import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.skip(process.env.E2E_MODE === "live", "Preview accessibility checks run without Supabase configuration.");

test("key screens have no automated WCAG A or AA violations", async ({ page }) => {
  for (const route of ["/", "/projects", "/projects/sofra", "/projects/sofra/board", "/projects/sofra/notes", "/projects/sofra/docs", "/settings", "/login"]) {
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const violations = results.violations.map((item) => ({
      id: item.id,
      impact: item.impact,
      nodes: item.nodes.map((node) => node.target.join(" ")),
    }));
    expect(violations, `Accessibility violations on ${route}`).toEqual([]);
  }
});

test("the open card menu has no automated WCAG violations", async ({ page }) => {
  await page.goto("/projects/sofra/board");
  await page.getByRole("button", { name: "Actions for Day 3 authentication and authorization" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.map((item) => item.id)).toEqual([]);
});
