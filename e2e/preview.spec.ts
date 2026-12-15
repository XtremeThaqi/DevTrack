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
  const title = "Day 3 authentication and authorization";
  const card = (column: string) =>
    page.getByRole("region", { name: new RegExp(`^${column}, \\d+ cards$`) }).getByRole("heading", { name: title });
  const actions = page.getByRole("button", { name: `Actions for ${title}` });
  await expect(card("In Progress")).toBeVisible();
  // No column selector on the card face; moves go through the ⋯ menu.
  await expect(page.getByRole("combobox", { name: /^Move / })).toHaveCount(0);

  // Escape closes the menu and returns focus to its button.
  await actions.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu", { name: `Actions for ${title}` });
  await expect(menu).toBeVisible();
  await expect(actions).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("menuitem", { name: "Planned" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(actions).toBeFocused();

  // Arrow keys move through the other columns; Enter moves the card.
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Planned" })).toBeFocused();
  await expect(menu.getByRole("menuitem", { name: "In Progress" })).toHaveCount(0);
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Blocked" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card("Blocked")).toBeVisible();
  await expect(page.getByRole("button", { name: `Actions for ${title}` })).toBeFocused();
  await expect(page.getByRole("status")).toContainText("session only");
  await page.reload();
  await expect(card("In Progress")).toBeVisible();
});

test("old section URLs redirect to the merged sections", async ({ page }) => {
  for (const [old, now] of [
    ["days", "/projects/sofra/notes?type=days"],
    ["tests", "/projects/sofra/notes?type=verification"],
    ["architecture", "/projects/sofra/docs"],
    ["reports", "/projects/sofra/docs"],
  ]) {
    await page.goto(`/projects/sofra/${old}`);
    await expect(page).toHaveURL(now);
    await expect(page.locator("h1")).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Docs", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mentor reports", level: 2 })).toBeVisible();
});

test("project sections are listed once, at every width", async ({ page }) => {
  await page.goto("/projects/sofra/board");
  const nav = page.getByRole("navigation", { name: "Project navigation" });
  // The sidebar on wide screens, tabs above the page on narrow ones; never both.
  await expect(nav).toHaveCount(1);
  await expect(nav.getByRole("link")).toHaveText(["Overview", "Board", "Notes", "Docs"]);
  await expect(nav.getByRole("link", { name: "Board" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Project sections" })).toHaveCount(0);
  await nav.getByRole("link", { name: "Notes" }).click();
  await expect(page).toHaveURL("/projects/sofra/notes");
  await expect(page.getByRole("heading", { name: "Notes", level: 1 })).toBeVisible();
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
