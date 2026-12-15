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

test("script payloads in a session project render as inert text", async ({
  page,
}) => {
  const dialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  const payload = `<img src=x onerror="window.__xss=1;alert(1)">`;
  await page.goto("/projects");
  await page.getByRole("button", { name: "New project" }).click();
  const form = page.getByRole("dialog", { name: "New session project" });
  await form.getByRole("textbox", { name: "Project name" }).fill(`XSS ${payload}`);
  await form
    .getByRole("textbox", { name: "Description" })
    .fill(`<script>window.__xss=1</script> [x](javascript:alert(1))`);
  await form
    .getByRole("textbox", { name: "Repository URL" })
    .fill(`https://github.com/x/y"><svg/onload=alert(1)>`);
  await form.getByRole("button", { name: "Apply for session" }).click();
  const row = page.locator("article.project-row").filter({ hasText: `XSS ${payload}` });
  await expect(row).toBeVisible();
  await expect(row).toContainText(`https://github.com/x/y"><svg/onload=alert(1)>`);
  await row.getByRole("link", { name: "Open" }).click();
  await expect(page.getByRole("main").getByText(`XSS ${payload}`).first()).toBeVisible();
  const findings = await page.evaluate(() => {
    const bad: string[] = [];
    if ((window as unknown as { __xss?: unknown }).__xss !== undefined) bad.push("window.__xss was set");
    for (const element of document.querySelectorAll("*"))
      for (const attribute of element.attributes)
        if (attribute.name.toLowerCase().startsWith("on") || /^\s*(javascript|data):/i.test(attribute.value))
          bad.push(`${element.tagName} ${attribute.name}`);
    if (document.querySelector('img[src="x"], iframe')) bad.push("payload element in the DOM");
    return bad;
  });
  expect(findings).toEqual([]);
  expect(dialogs).toEqual([]);
});
