import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

// Stored XSS: save script payloads in every user-written field through the
// app's API, open every screen that shows them, and check that nothing runs
// and no payload becomes markup. Uses disposable account A only: never the
// shared demo, which other visitors see.

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const config = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  email: process.env.E2E_USER_A_EMAIL,
  password: process.env.E2E_USER_A_PASSWORD,
};

test.skip(process.env.E2E_MODE !== "live", "Requires live DevTrack mode.");
test.skip(
  Object.values(config).some((value) => !value),
  "Requires disposable account A and the public Supabase configuration.",
);

// Each payload would call alert() or set window.__xss if it ever ran.
const img = `<img src=x onerror="window.__xss=1;alert(1)">`;
const payloads = [
  img,
  `<script>window.__xss=1;alert(1)</script>`,
  `<svg/onload=window.__xss=1>`,
  `"><iframe src="javascript:alert(1)"></iframe>`,
  `<a href="javascript:alert(1)">click</a>`,
  `[markdown link](javascript:alert(1))`,
  `![markdown image](x" onerror="alert(1))`,
  `[data link](data:text/html,<script>alert(1)</script>)`,
  `<details open ontoggle=alert(1)>`,
  `{{constructor.constructor('alert(1)')()}}`,
].join("\n");

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(config.email!);
  await page.locator('input[name="password"]').fill(config.password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");
}

// Nothing ran, and no element anywhere carries an event handler attribute,
// a script URL or the payload's image.
async function expectInert(page: Page, dialogs: string[]) {
  const findings = await page.evaluate(() => {
    const bad: string[] = [];
    if ((window as unknown as { __xss?: unknown }).__xss !== undefined) bad.push("window.__xss was set");
    for (const element of document.querySelectorAll("*")) {
      for (const attribute of element.attributes) {
        const name = attribute.name.toLowerCase();
        const value = attribute.value.trim().toLowerCase();
        if (name.startsWith("on")) bad.push(`${element.tagName} has ${name}`);
        if (["href", "src", "action", "formaction", "xlink:href"].includes(name) && /^(javascript|data|vbscript):/.test(value))
          bad.push(`${element.tagName} ${name}=${value.slice(0, 40)}`);
      }
    }
    if (document.querySelector('img[src="x"], iframe, details[ontoggle]')) bad.push("payload element in the DOM");
    return bad;
  });
  expect(findings).toEqual([]);
  expect(dialogs).toEqual([]);
}

test("stored script payloads render as inert text on every screen", async ({ page }) => {
  test.setTimeout(150_000);
  const dialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  const marker = crypto.randomUUID().slice(0, 8);
  const name = `XSS ${marker} ${img}`.slice(0, 80);
  let projectId: string | undefined;
  let originalDisplayName: string | undefined;

  await signIn(page);
  const post = async (resource: string, data: Record<string, unknown>) => {
    const response = await page.request.post(`/api/data/${resource}`, { data });
    expect(response.status(), `${resource}: ${await response.text()}`).toBe(201);
    return (await response.json()).data as { id: string };
  };
  try {
    projectId = (
      await post("projects", {
        name,
        description: payloads.slice(0, 300),
        stack: `${img} <script>alert(1)</script>`,
        // Not a usable repository, so its address is shown as text.
        repository_url: `https://github.com/x/y"><svg/onload=alert(1)>`,
        status: "Active",
      })
    ).id;
    await post("tasks", { project_id: projectId, title: `Task ${img}`, description: payloads });
    await post("tasks", { project_id: projectId, title: `Done ${img}`, description: payloads, column_name: "Verified", completed_at: new Date().toISOString() });
    await post("milestones", { project_id: projectId, title: `Milestone ${img}`, description: payloads });
    await post("development_logs", {
      project_id: projectId,
      title: `Day ${img}`,
      body: payloads,
      evidence_state: "verified",
      source_url: `https://example.com/?q="><script>alert(1)</script>`,
    });
    for (const kind of ["architecture", "api", "review", "note"])
      await post("project_documents", { project_id: projectId, title: `${kind} ${img}`, kind, body_markdown: payloads });
    await post("project_documents", {
      project_id: projectId,
      title: `Verification ${img}`,
      kind: "note",
      body_markdown: payloads,
      source_key: `verification:${crypto.randomUUID()}`,
    });
    await post("saved_reports", { project_id: projectId, title: `Report ${img}`, body_markdown: `# Week\n\n${payloads}` });

    // The API refuses script and data links outright.
    for (const link of ["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "JaVaScRiPt:alert(1)"]) {
      const refused = await page.request.post("/api/data/development_logs", {
        data: { project_id: projectId, title: "Bad link", source_url: link },
      });
      expect(refused.status(), link).toBe(400);
      const project = await page.request.patch(`/api/data/projects?id=${projectId}`, { data: { repository_url: link } });
      expect(project.status(), link).toBe(400);
    }

    const profile = await page.request.get("/api/data/profiles");
    originalDisplayName = (await profile.json()).data?.display_name ?? "";
    expect((await page.request.patch("/api/data/profiles", { data: { display_name: img } })).status()).toBe(200);

    const screens: [string, string][] = [
      ["/", name],
      ["/projects", name],
      [`/projects/${projectId}`, `Day ${img}`],
      [`/projects/${projectId}/notes`, `Day ${img}`],
      [`/projects/${projectId}/notes?type=verification`, `Verification ${img}`],
      [`/projects/${projectId}/board`, `Task ${img}`],
      [`/projects/${projectId}/docs`, `architecture ${img}`],
      [`/projects/${projectId}/docs`, `Report ${img}`],
      ["/settings", ""],
    ];
    for (const [path, text] of screens) {
      await page.goto(path);
      if (text) await expect(page.getByText(text, { exact: false }).first(), path).toBeVisible();
      else await expect(page.getByRole("textbox", { name: /display name/i })).toHaveValue(img);
      await expectInert(page, dialogs);
    }
    // The payload is visible as text, exactly as typed.
    await page.goto(`/projects/${projectId}/notes?type=days`);
    await expect(page.getByText(`[markdown link](javascript:alert(1))`, { exact: false }).first()).toBeVisible();
    const evidence = page.getByRole("link", { name: /Evidence link/ }).first();
    await expect(evidence).toHaveAttribute("href", /^https:\/\/example\.com\//);
    await page.goto("/projects");
    await expect(page.getByText(`https://github.com/x/y"><svg/onload=alert(1)>`, { exact: false }).first()).toBeVisible();
    await expectInert(page, dialogs);
  } finally {
    if (originalDisplayName !== undefined)
      await page.request.patch("/api/data/profiles", { data: { display_name: originalDisplayName } });
    if (projectId) expect((await page.request.delete(`/api/data/projects?id=${projectId}`)).status()).toBe(200);
  }
});

test("the database refuses script links that skip the app's API", async () => {
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const client = createClient(config.url!, config.key!, options);
  const signedIn = await client.auth.signInWithPassword({ email: config.email!, password: config.password! });
  expect(signedIn.error).toBeNull();
  const userId = signedIn.data.user!.id;
  const project = await client
    .from("projects")
    .insert({ user_id: userId, name: `XSS direct ${crypto.randomUUID().slice(0, 8)}` })
    .select("id")
    .single();
  expect(project.error).toBeNull();
  try {
    for (const link of ["javascript:alert(1)", "data:text/html,x", "https://ok.example/ has space"]) {
      const log = await client
        .from("development_logs")
        .insert({ user_id: userId, project_id: project.data!.id, title: "Bad link", source_url: link });
      expect(log.error?.code, link).toBe("23514");
      const update = await client.from("projects").update({ repository_url: link }).eq("id", project.data!.id);
      expect(update.error?.code, link).toBe("23514");
    }
  } finally {
    await client.from("projects").delete().eq("id", project.data!.id);
    await client.auth.signOut({ scope: "local" });
  }
});
