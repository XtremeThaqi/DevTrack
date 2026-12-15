import { expect, test, type Page } from "@playwright/test";

// Every page gets the security headers, and the app works under its
// Content-Security-Policy: no violation on any screen, charts and the board
// included. In live mode this opens the shared demo through "Try the demo"
// and only reads it.

const live = process.env.E2E_MODE === "live";

async function watchViolations(page: Page) {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/content security policy|refused to (load|execute|apply|connect|frame)/i.test(message.text()))
      violations.push(message.text());
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`Refused to load (CSP ${event.effectiveDirective}): ${event.blockedURI}`);
    });
  });
  return violations;
}

// The page hydrated and its scripts run: the command palette opens.
async function expectInteractive(page: Page) {
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Go to a screen" })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await page.keyboard.press("Escape");
}

test("pages carry the security headers and a nonce policy", async ({ page }) => {
  const response = await page.goto("/login");
  const headers = response!.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(headers["x-powered-by"]).toBeUndefined();
  const policy = headers["content-security-policy"];
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).not.toContain("unsafe-eval");
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  expect(nonce).toBeTruthy();
  // Every script in the page carries this response's nonce.
  const scripts = await page.locator("script").evaluateAll((elements) =>
    elements.map((element) => (element as HTMLScriptElement).nonce),
  );
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.every((value) => value === nonce)).toBe(true);
  // API responses get the headers too.
  const api = await page.request.get("/api/health");
  expect(api.headers()["x-content-type-options"]).toBe("nosniff");
  expect(api.headers()["content-security-policy"]).toContain("default-src 'self'");
});

test("the preview works with no policy violations", async ({ page, isMobile }) => {
  test.skip(live, "Preview screens run without Supabase configuration.");
  const violations = await watchViolations(page);
  for (const path of ["/", "/projects", "/projects/sofra", "/projects/sofra/board", "/projects/sofra/notes", "/projects/sofra/docs", "/projects/sofra/days", "/settings", "/login"]) {
    await page.goto(path);
    await expect(page.locator("h1").first(), path).toBeVisible();
  }
  await page.goto("/");
  // The chart renders as SVG bars.
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
  if (!isMobile) await expectInteractive(page);
  await page.goto("/projects/sofra/board");
  await page.getByRole("button", { name: "Actions for Day 3 authentication and authorization" }).click();
  await page.getByRole("menuitem", { name: "Blocked" }).click();
  await expect(page.getByRole("region", { name: /^Blocked, / }).getByRole("heading", { name: "Day 3 authentication and authorization" })).toBeVisible();
  expect(violations).toEqual([]);
});

test("Try the demo, the board and the charts work with no policy violations", async ({ page }) => {
  test.skip(!live, "Requires live DevTrack mode.");
  const violations = await watchViolations(page);
  await page.goto("/login");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Development, at a glance" })).toBeVisible();
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
  await expectInteractive(page);
  await page.goto("/projects");
  const open = page.getByRole("link", { name: /^Open/ }).first();
  await expect(open).toBeVisible();
  await open.click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  const base = new URL(page.url()).pathname;
  for (const section of ["", "/board", "/notes", "/docs"]) {
    await page.goto(`${base}${section}`);
    await expect(page.locator("h1").first()).toBeVisible();
  }
  await page.goto(`${base}/board`);
  await page.getByRole("button", { name: /^Actions for / }).first().click();
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/settings");
  await expect(page.getByText(/shared demo/i).first()).toBeVisible();
  expect(violations).toEqual([]);
  // End this demo session (local scope: other visitors stay signed in).
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(violations).toEqual([]);
});
