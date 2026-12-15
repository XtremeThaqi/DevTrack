import { expect, test, type Page } from "@playwright/test";

const accountA = {
  email: process.env.E2E_USER_A_EMAIL,
  password: process.env.E2E_USER_A_PASSWORD,
};
const accountB = {
  email: process.env.E2E_USER_B_EMAIL,
  password: process.env.E2E_USER_B_PASSWORD,
};
test.skip(
  process.env.E2E_MODE !== "live",
  "Requires a configured DevTrack Supabase project.",
);
test.skip(
  !accountA.email ||
    !accountA.password ||
    !accountB.email ||
    !accountB.password,
  "Requires two disposable, confirmed test accounts.",
);

// A task card in a board column; columns are regions named "<column>, <n> tasks".
function cardIn(page: Page, column: string, title: string) {
  return page
    .getByRole("region", { name: new RegExp(`^${column}, \\d+ tasks$`) })
    .getByRole("button", { name: title, exact: true });
}

async function signIn(
  page: Page,
  account: { email?: string; password?: string },
) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(account.email!);
  await page.locator('input[name="password"]').fill(account.password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { name: "Development, at a glance" }),
  ).toBeVisible();
  // Regression: Home kept the 401 from /login until a reload.
  await expect(page.getByText("Sign in to continue.")).toHaveCount(0);
}

test("saved work survives sessions and is isolated between accounts", async ({
  page,
  browser,
}, testInfo) => {
  const marker = crypto.randomUUID().slice(0, 8);
  const projectName = `DevTrack QA ${marker}`;
  const taskName = `Task ${marker}`;
  let projectId: string | undefined;
  let taskId: string | undefined;
  expect((await page.request.get("/api/data/projects")).status()).toBe(401);
  await signIn(page, accountA);
  // Remember the display name so the run can put it back afterwards.
  const originalDisplayName: string =
    (await (await page.request.get("/api/data/profiles")).json()).data
      ?.display_name ?? "";
  let displayNameChanged = false;
  try {
    await page.goto("/projects");
    await page.getByRole("button", { name: "New project" }).click();
    const form = page.getByRole("dialog", { name: "New project" });
    await form.getByRole("textbox", { name: "Project name" }).fill(projectName);
    // Record the id from the create response, so cleanup can delete the
    // project however early a later step fails.
    const createResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/data/projects" &&
        response.request().method() === "POST",
    );
    await form.getByRole("button", { name: "Save project" }).click();
    const created = await createResponse;
    expect(created.status()).toBe(201);
    projectId = (await created.json()).data.id as string;
    expect(projectId).toMatch(/^[0-9a-f-]{36}$/);
    const row = page
      .locator("article.project-row")
      .filter({ hasText: projectName });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: `Pin ${projectName}` }).click();
    await expect(
      row.getByRole("button", { name: `Unpin ${projectName}` }),
    ).toBeVisible();
    await row.getByRole("button", { name: "Edit" }).click();
    await page
      .getByRole("dialog")
      .getByRole("textbox", { name: "Description" })
      .fill("Saved QA project");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save project" })
      .click();
    await expect(row).toContainText("Saved QA project");
    await row.getByRole("button", { name: "Archive" }).click();
    await page
      .getByRole("dialog", { name: "Archive project?" })
      .getByRole("button", { name: "Archive" })
      .click();
    await page
      .getByRole("combobox", { name: "Filter projects" })
      .selectOption("archived");
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Restore" }).click();
    await page
      .getByRole("dialog", { name: "Restore project?" })
      .getByRole("button", { name: "Restore" })
      .click();
    await page
      .getByRole("combobox", { name: "Filter projects" })
      .selectOption("all");
    // Pin, edit, archive and restore are partial updates: none may reset the rest.
    await expect(row).toContainText("Saved QA project");
    await expect(
      row.getByRole("button", { name: `Unpin ${projectName}` }),
    ).toBeVisible();
    await row.getByRole("link", { name: "Open" }).click();
    await expect(page).toHaveURL(`/projects/${projectId}`);

    await page
      .getByRole("navigation", { name: "Project navigation" })
      .getByRole("link", { name: "Board" })
      .click();
    await page.getByRole("button", { name: "New task" }).click();
    const taskDialog = page.getByRole("dialog", { name: "New task" });
    await taskDialog.getByRole("textbox", { name: "Title" }).fill(taskName);
    await taskDialog.getByRole("button", { name: "Save" }).click();
    await expect(cardIn(page, "Planned", taskName)).toBeVisible();

    // Clicking a card opens its editor; the face shows only the title, a
    // description when there is one, and the due date.
    const card = page.locator("article.kanban-card").filter({ hasText: taskName });
    await expect(card.getByText("No description")).toHaveCount(0);
    await card.click({ position: { x: 12, y: 40 } });
    const editTask = page.getByRole("dialog", { name: "Edit task" });
    await editTask.getByLabel("Due date").fill("2027-03-14");
    await editTask.getByRole("button", { name: "Save" }).click();
    await expect(editTask).toHaveCount(0);
    await expect(card.locator("time")).toHaveAttribute("datetime", "2027-03-14");

    // Drag and drop moves a card between columns.
    const dragged = page.waitForResponse(
      (response) =>
        response.url().includes("/api/data/tasks") &&
        response.request().method() === "PATCH",
    );
    await card.dragTo(page.getByRole("region", { name: /^Blocked, / }));
    expect((await dragged).status()).toBe(200);
    await expect(cardIn(page, "Blocked", taskName)).toBeVisible();

    // Wait for the move to be saved; reloading first would abort the PATCH.
    const moved = page.waitForResponse(
      (response) =>
        response.url().includes("/api/data/tasks") &&
        response.request().method() === "PATCH",
    );
    await page.getByRole("button", { name: `Actions for ${taskName}` }).click();
    await page.getByRole("menuitem", { name: "Verified" }).click();
    expect((await moved).status()).toBe(200);
    await page.reload();
    await expect(cardIn(page, "Verified", taskName)).toBeVisible();
    const taskList = await page.request.get(
      `/api/data/tasks?project_id=${projectId}`,
    );
    expect(taskList.status()).toBe(200);
    taskId = (await taskList.json()).data.find(
      (item: { title: string }) => item.title === taskName,
    )?.id;
    expect(taskId).toMatch(/^[0-9a-f-]{36}$/);

    await page
      .getByRole("navigation", { name: "Project navigation" })
      .getByRole("link", { name: "Overview" })
      .click();
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const milestoneDialog = page.getByRole("dialog", { name: "New milestone" });
    await milestoneDialog
      .getByRole("textbox", { name: "Title" })
      .fill(`Milestone ${marker}`);
    await milestoneDialog.getByRole("button", { name: "Save" }).click();
    // A checkbox completes a milestone; Edit and Delete sit in its ⋯ menu.
    const done = page.getByRole("checkbox", { name: `Mark Milestone ${marker} complete` });
    await expect(done).not.toBeChecked();
    const completed = page.waitForResponse(
      (response) =>
        response.url().includes("/api/data/milestones") &&
        response.request().method() === "PATCH",
    );
    await done.check();
    expect((await completed).status()).toBe(200);
    await expect(done).toBeChecked();
    await page.getByRole("button", { name: `Actions for Milestone ${marker}` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    const editMilestone = page.getByRole("dialog", { name: "Edit milestone" });
    await editMilestone.getByLabel("Target date").fill("2027-01-08");
    await editMilestone.getByRole("button", { name: "Save" }).click();
    await expect(editMilestone).toHaveCount(0);
    await expect(page.locator("li.milestone-row").filter({ hasText: `Milestone ${marker}` }).locator("time")).toHaveText("8 Jan 2027");
    await page.reload();
    await expect(page.getByRole("checkbox", { name: `Mark Milestone ${marker} complete` })).toBeChecked();

    for (const [section, button, dialog, title] of [
      ["Notes", "New note", "New note", `Day ${marker}`],
      ["Docs", "Add document", "New document", `Architecture ${marker}`],
    ]) {
      await page
        .getByRole("navigation", { name: "Project navigation" })
        .getByRole("link", { name: section })
        .click();
      await page.getByRole("button", { name: button }).click();
      const editor = page.getByRole("dialog", { name: dialog });
      await editor.getByRole("textbox", { name: "Title" }).fill(title);
      await editor.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
    }
    // Notes are edited from their ⋯ menu, under the new type names.
    await page
      .getByRole("navigation", { name: "Project navigation" })
      .getByRole("link", { name: "Notes" })
      .click();
    await expect(page.getByRole("combobox", { name: "Show" }).locator("option")).toHaveText([
      "All notes (1)", "Dev log (1)", "Verification (0)", "Review (0)",
    ]);
    // At 375px too, the menu sits at the top right of the note, beside its
    // title, not on a row of its own.
    const desktopSize = page.viewportSize();
    await page.setViewportSize({ width: 375, height: 812 });
    const noteTitle = await page.getByRole("heading", { name: `Day ${marker}` }).boundingBox();
    const noteMenu = await page.getByRole("button", { name: `Actions for Day ${marker}` }).boundingBox();
    expect(noteTitle && noteMenu).toBeTruthy();
    expect(noteMenu!.y).toBeLessThan(noteTitle!.y + noteTitle!.height);
    expect(noteMenu!.x).toBeGreaterThan(noteTitle!.x + noteTitle!.width - 1);
    expect(noteMenu!.x + noteMenu!.width).toBeLessThanOrEqual(375);
    if (desktopSize) await page.setViewportSize(desktopSize);
    await page.getByRole("button", { name: `Actions for Day ${marker}` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await expect(page.getByRole("dialog", { name: "Edit dev log" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await page
      .getByRole("navigation", { name: "Project navigation" })
      .getByRole("link", { name: "Docs" })
      .click();

    await page.getByRole("button", { name: "New report" }).click();
    const report = page.getByRole("dialog", { name: "New report" });
    await report
      .getByRole("textbox", { name: "Title" })
      .fill(`Report ${marker}`);
    await report
      .getByRole("textbox", { name: "Markdown report" })
      .fill(`# Report ${marker}`);
    await report.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(`# Report ${marker}`)).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Markdown" }).click();
    expect((await download).suggestedFilename()).toMatch(/\.md$/);

    await page.goto("/settings");
    await page
      .getByRole("textbox", { name: "Display name" })
      .fill(`QA ${marker}`);
    displayNameChanged = true;
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByRole("status")).toContainText("saved");
    await page.reload();
    await expect(
      page.getByRole("textbox", { name: "Display name" }),
    ).toHaveValue(`QA ${marker}`);

    const state = testInfo.outputPath("session.json");
    await page.context().storageState({ path: state });
    const resumed = await browser.newContext({
      storageState: state,
      baseURL: "http://localhost:3100",
    });
    try {
      const resumedPage = await resumed.newPage();
      await resumedPage.goto(`/projects/${projectId}/board`);
      await expect(cardIn(resumedPage, "Verified", taskName)).toBeVisible();
    } finally {
      await resumed.close();
    }

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
    expect((await page.request.get("/api/data/projects")).status()).toBe(401);
    await signIn(page, accountA);
    await page.goto(`/projects/${projectId}/board`);
    await expect(cardIn(page, "Verified", taskName)).toBeVisible();

    const second = await browser.newContext({
      baseURL: "http://localhost:3100",
    });
    try {
      const other = await second.newPage();
      await signIn(other, accountB);
      const list = await other.request.get("/api/data/projects");
      expect(list.status()).toBe(200);
      expect(JSON.stringify(await list.json())).not.toContain(projectId);
      expect(
        (
          await other.request.get(`/api/data/tasks?project_id=${projectId}`)
        ).status(),
      ).toBe(404);
      expect(
        (
          await other.request.patch(`/api/data/projects?id=${projectId}`, {
            data: { name: "Forbidden" },
          })
        ).status(),
      ).toBe(404);
      expect(
        (
          await other.request.delete(`/api/data/projects?id=${projectId}`)
        ).status(),
      ).toBe(404);
      expect(
        (
          await other.request.patch(`/api/data/tasks?id=${taskId}`, {
            data: { title: "Forbidden" },
          })
        ).status(),
      ).toBe(404);
      expect(
        (await other.request.delete(`/api/data/tasks?id=${taskId}`)).status(),
      ).toBe(404);
      expect(
        (
          await other.request.post("/api/data/tasks", {
            data: { project_id: projectId, title: "Forbidden" },
          })
        ).status(),
      ).toBe(404);
      const ownProfile = await other.request.get("/api/data/profiles");
      const bId = (await ownProfile.json()).data?.id;
      expect(bId).toMatch(/^[0-9a-f-]{36}$/);
      expect(
        (
          await other.request.patch(`/api/data/projects?id=${projectId}`, {
            data: { user_id: bId },
          })
        ).status(),
      ).toBe(400);
    } finally {
      await second.close();
    }
  } finally {
    // Delete by id, and also any project left with this run's name (in case
    // the create response was never read), so a failed run leaves nothing.
    const leftovers = new Set(projectId ? [projectId] : []);
    const listed = await page.request
      .get("/api/data/projects")
      .then((response) => response.json())
      .catch(() => ({ data: [] }));
    for (const project of (listed.data ?? []) as { id: string; name: string }[])
      if (project.name === projectName) leftovers.add(project.id);
    for (const id of leftovers) {
      const deleted = await page.request.delete(`/api/data/projects?id=${id}`);
      expect.soft(deleted.status(), `cleanup of ${projectName}`).toBe(200);
    }
    if (displayNameChanged)
      await page.request.patch("/api/data/profiles", {
        data: { display_name: originalDisplayName },
      });
  }
});

// Holds every saved-data request until the returned function is called, so a
// page can be checked while it is still loading.
async function holdSavedData(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/data/**", async (route) => {
    await gate;
    await route.continue().catch(() => {});
  });
  return release;
}

test("pages show placeholders, never empty states, while saved data loads", async ({
  page,
  browser,
}) => {
  const marker = crypto.randomUUID().slice(0, 8);
  const projectName = `DevTrack QA loading ${marker}`;
  const taskName = `Loading task ${marker}`;
  await signIn(page, accountA);
  const created = await page.request.post("/api/data/projects", {
    data: { name: projectName, status: "Active" },
  });
  expect(created.status()).toBe(201);
  const projectId: string = (await created.json()).data.id;
  const viewer = await browser.newContext();
  try {
    expect(
      (
        await page.request.post("/api/data/tasks", {
          data: { project_id: projectId, title: taskName, column_name: "Planned" },
        })
      ).status(),
    ).toBe(201);
    const watched = await viewer.newPage();
    // Records any empty state that appears, however briefly, so a flash
    // between the placeholders and the data is caught too.
    await watched.addInitScript(() => {
      const seen: string[] = [];
      Object.assign(window, { __emptySeen: seen });
      // "No projects" is also what the sidebar's project switcher says.
      const patterns = ["Page unavailable", "Sign in to continue.", "No projects"];
      new MutationObserver(() => {
        document
          .querySelectorAll(".empty-state, .kanban-empty")
          .forEach((element) => seen.push(element.textContent ?? ""));
        const text = document.body?.innerText ?? "";
        for (const pattern of patterns) if (text.includes(pattern)) seen.push(pattern);
      }).observe(document, { childList: true, subtree: true, characterData: true });
    });
    const emptySeen = () =>
      watched.evaluate(() => (window as unknown as { __emptySeen: string[] }).__emptySeen);
    const expectOnlyPlaceholders = async () => {
      await expect(watched.locator(".skeleton").first()).toBeVisible();
      await watched.waitForTimeout(1500);
      expect(await emptySeen()).toEqual([]);
      await expect(watched.locator(".skeleton").first()).toBeVisible();
    };

    // Home, straight after signing in (no page load in between).
    await watched.goto("/login");
    let release = await holdSavedData(watched);
    await watched.getByRole("textbox", { name: "Email" }).fill(accountA.email!);
    await watched.locator('input[name="password"]').fill(accountA.password!);
    await watched.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(watched).toHaveURL("/");
    await expectOnlyPlaceholders();
    release();
    await expect(watched.getByRole("link", { name: new RegExp(projectName) })).toBeVisible();
    await expect(watched.locator(".skeleton")).toHaveCount(0);

    for (const [path, ready] of [
      ["/projects", watched.getByRole("heading", { name: projectName })],
      [`/projects/${projectId}`, watched.getByText(taskName).first()],
      [`/projects/${projectId}/board`, watched.getByRole("heading", { name: taskName })],
    ] as const) {
      release = await holdSavedData(watched);
      await watched.goto(path);
      await expectOnlyPlaceholders();
      release();
      await expect(ready, path).toBeVisible();
      await expect(watched.locator(".skeleton"), path).toHaveCount(0);
    }
  } finally {
    await viewer.close();
    await page.request.delete(`/api/data/projects?id=${projectId}`);
  }
});

test("a project created while the list is still loading stays listed", async ({
  page,
}) => {
  const projectName = `DevTrack QA early ${crypto.randomUUID().slice(0, 8)}`;
  await signIn(page, accountA);
  await page.waitForLoadState("networkidle");
  // The first project-list request on /projects is answered by the server
  // straight away, before the project exists, but reaches the page only
  // after the project has been created.
  let armed = true;
  await page.route("**/api/data/projects*", async (route) => {
    if (!armed || route.request().method() !== "GET") return route.fallback();
    armed = false;
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 4000));
    await route.fulfill({ response }).catch(() => {});
  });
  try {
    await page.goto("/projects");
    await page.getByRole("button", { name: "New project" }).click();
    const form = page.getByRole("dialog", { name: "New project" });
    await form.getByRole("textbox", { name: "Project name" }).fill(projectName);
    await form.getByRole("button", { name: "Save project" }).click();
    await expect(form).toBeHidden();
    expect(armed).toBe(false);
    await expect(
      page.getByRole("heading", { name: projectName }),
    ).toBeVisible({ timeout: 15_000 });
    // Still there once every pending request has settled.
    await page.waitForTimeout(1500);
    await expect(page.getByRole("heading", { name: projectName })).toBeVisible();
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    const listed = await page.request
      .get("/api/data/projects")
      .then((response) => response.json())
      .catch(() => ({ data: [] }));
    for (const project of (listed.data ?? []) as { id: string; name: string }[])
      if (project.name === projectName)
        expect
          .soft((await page.request.delete(`/api/data/projects?id=${project.id}`)).status())
          .toBe(200);
  }
});
