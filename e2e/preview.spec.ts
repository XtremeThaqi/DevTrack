import { expect, test } from "@playwright/test";

test.skip(
  process.env.E2E_MODE === "live",
  "Preview checks run without Supabase configuration.",
);

test("renders factual home and labeled example projects", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Development, at a glance" }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Sofra", { exact: false }).first(),
  ).toBeVisible();
  await page.goto("/projects");
  await expect(
    page.getByRole("heading", { name: "Projects", exact: true }),
  ).toBeVisible();
  // Row actions repeat the project name for screen readers; match the heading.
  await expect(
    page.getByRole("heading", { name: "BLINI Restaurant" }),
  ).toBeVisible();
  await expect(page.getByText("EXAMPLE").first()).toBeVisible();
  await page.getByPlaceholder("Search projects").fill("portfolio");
  await expect(
    page.getByRole("heading", { name: "Personal Portfolio" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "BLINI Restaurant" }),
  ).toHaveCount(0);
});

test("board moves are keyboard accessible and explicitly session only", async ({
  page,
}) => {
  await page.goto("/projects/sofra/board");
  const selector = page.getByRole("combobox", {
    name: "Move Day 3 authentication and authorization to column",
  });
  await expect(selector).toHaveValue("In Progress");
  await selector.selectOption("Blocked");
  await expect(selector).toHaveValue("Blocked");
  await expect(page.getByRole("status")).toContainText("session only");
  await page.reload();
  await expect(
    page.getByRole("combobox", {
      name: "Move Day 3 authentication and authorization to column",
    }),
  ).toHaveValue("In Progress");
});

test("login preview clearly disclaims authentication", async ({ page }) => {
  await page.goto("/login");
  await expect(
    page.getByText(/preview|demo|not connected/i).first(),
  ).toBeVisible();
});

test("responsive navigation and focus stay usable", async ({
  page,
  isMobile,
}) => {
  await page.goto("/projects");
  if (isMobile) {
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(
      page.getByRole("navigation", { name: "Global navigation" }).last(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Close navigation" }).last().click();
  } else {
    // The shortcut listener is attached once React has hydrated the page,
    // which can be after the load event; a press before that is lost.
    // Retry the shortcut until the dialog opens.
    await expect(async () => {
      await page.keyboard.press("Control+k");
      await expect(
        page.getByRole("dialog", { name: "Go to a screen" }),
      ).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: "Go to a screen" }),
    ).toHaveCount(0);
  }
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
