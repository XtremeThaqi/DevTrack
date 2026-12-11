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
    await form.getByRole("button", { name: "Save project" }).click();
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
    projectId = new URL(page.url()).pathname.split("/")[2];
    expect(projectId).toMatch(/^[0-9a-f-]{36}$/);

    await page
      .getByRole("navigation", { name: "Project sections" })
      .getByRole("link", { name: "Task Board" })
      .click();
    await page.getByRole("button", { name: "New task" }).click();
    const taskDialog = page.getByRole("dialog", { name: "New task" });
    await taskDialog.getByRole("textbox", { name: "Title" }).fill(taskName);
    await taskDialog.getByRole("button", { name: "Save" }).click();
    // Wait for the move to be saved; reloading first would abort the PATCH.
    const moved = page.waitForResponse(
      (response) =>
        response.url().includes("/api/data/tasks") &&
        response.request().method() === "PATCH",
    );
    await page
      .getByRole("combobox", { name: `Move ${taskName}` })
      .selectOption("Verified");
    expect((await moved).status()).toBe(200);
    await page.reload();
    await expect(
      page.getByRole("combobox", { name: `Move ${taskName}` }),
    ).toHaveValue("Verified");
    const taskList = await page.request.get(
      `/api/data/tasks?project_id=${projectId}`,
    );
    expect(taskList.status()).toBe(200);
    taskId = (await taskList.json()).data.find(
      (item: { title: string }) => item.title === taskName,
    )?.id;
    expect(taskId).toMatch(/^[0-9a-f-]{36}$/);

    await page
      .getByRole("navigation", { name: "Project sections" })
      .getByRole("link", { name: "Overview" })
      .click();
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const milestoneDialog = page.getByRole("dialog", { name: "New milestone" });
    await milestoneDialog
      .getByRole("textbox", { name: "Title" })
      .fill(`Milestone ${marker}`);
    await milestoneDialog.getByRole("button", { name: "Save" }).click();
    // Row actions repeat the title for screen readers, so match by role.
    await expect(
      page.getByRole("button", { name: `Mark complete Milestone ${marker}` }),
    ).toBeVisible();

    for (const [section, button, dialog, title] of [
      ["Development Days", "New note", "New development note", `Day ${marker}`],
      [
        "API & Architecture",
        "Add document",
        "New document",
        `Architecture ${marker}`,
      ],
    ]) {
      await page
        .getByRole("navigation", { name: "Project sections" })
        .getByRole("link", { name: section })
        .click();
      await page.getByRole("button", { name: button }).click();
      const editor = page.getByRole("dialog", { name: dialog });
      await editor.getByRole("textbox", { name: "Title" }).fill(title);
      await editor.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
    }

    await page
      .getByRole("navigation", { name: "Project sections" })
      .getByRole("link", { name: "Mentor Reports" })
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
      await expect(
        resumedPage.getByRole("combobox", { name: `Move ${taskName}` }),
      ).toHaveValue("Verified");
    } finally {
      await resumed.close();
    }

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
    expect((await page.request.get("/api/data/projects")).status()).toBe(401);
    await signIn(page, accountA);
    await page.goto(`/projects/${projectId}/board`);
    await expect(
      page.getByRole("combobox", { name: `Move ${taskName}` }),
    ).toHaveValue("Verified");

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
    if (projectId)
      await page.request.delete(`/api/data/projects?id=${projectId}`);
    if (displayNameChanged)
      await page.request.patch("/api/data/profiles", {
        data: { display_name: originalDisplayName },
      });
  }
});
