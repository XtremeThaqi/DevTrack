import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.skip(
  process.env.E2E_MODE !== "live",
  "Requires the configured DevTrack Supabase build.",
);

test("anonymous requests cannot open saved work", async ({ page }) => {
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/login\?next=%2Fprojects$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  expect((await page.request.get("/api/data/projects")).status()).toBe(401);
  expect(
    (
      await page.request.post("/api/data/projects", {
        data: { name: "Unauthorized" },
      })
    ).status(),
  ).toBe(401);

  await page.goto("/auth/callback");
  await expect(page).toHaveURL(/\/login\?message=/);
  await expect(
    page.getByRole("alert").filter({ hasText: "incomplete or expired" }),
  ).toBeVisible();
});

test("login stays usable and accessible on desktop and mobile", async ({
  page,
}) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `Horizontal overflow at ${width}px`,
    ).toBe(true);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      results.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target),
      })),
      `Accessibility violations at ${width}px`,
    ).toEqual([]);

    await page.getByRole("tab", { name: "Sign in" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Register" })).toBeFocused();
    await expect(page.getByRole("tab", { name: "Register" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(
      page.getByRole("heading", { name: "Create account" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create account" }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Reset" }).click();
    await expect(
      page.getByRole("heading", { name: "Reset password" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Send reset link" }),
    ).toBeVisible();
  }
});
