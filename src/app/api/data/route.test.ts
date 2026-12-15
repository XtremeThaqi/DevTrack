import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const auth = vi.hoisted(() => ({
  configured: true,
  user: null as { id: string; email?: string } | null,
  ownedProject: null as string | null,
  projectOwner: null as string | null,
  inserted: [] as unknown[],
  // Rows the user already has, per table, for the record limit check.
  counts: {} as Record<string, number>,
  counted: [] as [string, string, string][],
  insertError: null as { code: string } | null,
}));
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured: () => auth.configured }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({
  auth: { getUser: async () => ({ data: { user: auth.user }, error: null }) },
  from: (table: string) => ({
    select: (_columns: string, options?: { count?: string; head?: boolean }) =>
      options?.head
        ? { eq: async (column: string, value: string) => (auth.counted.push([table, column, value]), { count: auth.counts[table] ?? 0, error: null }) }
        : { eq: (_: string, projectId: string) => ({ eq: (__: string, userId: string) => ({ maybeSingle: async () => ({ data: projectId === auth.ownedProject && userId === auth.projectOwner ? { id: projectId } : null }) }) }) },
    insert: (row: unknown) => {
      if (!auth.insertError) auth.inserted.push(row);
      return { select: () => ({ single: async () => (auth.insertError ? { data: null, error: auth.insertError } : { data: row, error: null }) }) };
    },
  }),
}) }));

import { GET, POST, PATCH, DELETE } from "./[resource]/route";
import { maxRequestBytes, recordLimits } from "@/lib/record-limits";

const context = (resource: string) => ({ params: Promise.resolve({ resource }) });
const request = (method: string, body?: unknown, query = "") => new NextRequest(`http://localhost:3000/api/data/projects${query}`, { method, ...(body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }) });

describe("data API access boundary", () => {
  beforeEach(() => { auth.configured = true; auth.user = null; auth.ownedProject = null; auth.projectOwner = null; auth.inserted = []; auth.counts = {}; auth.counted = []; auth.insertError = null; });
  it("rejects every operation without a session", async () => {
    expect((await GET(request("GET"), context("projects"))).status).toBe(401);
    expect((await POST(request("POST", { name: "Test" }), context("projects"))).status).toBe(401);
    expect((await PATCH(request("PATCH", { name: "Test" }, "?id=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"), context("projects"))).status).toBe(401);
    expect((await DELETE(request("DELETE", undefined, "?id=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"), context("projects"))).status).toBe(401);
  });
  it("fails closed when persistence is unconfigured", async () => {
    auth.configured = false;
    expect((await GET(request("GET"), context("projects"))).status).toBe(503);
  });
  it("rejects cross-origin writes", async () => {
    const crossSite = new NextRequest("http://localhost:3000/api/data/projects", {
      method: "POST",
      headers: { origin: "https://other.example", "content-type": "application/json" },
      body: JSON.stringify({ name: "Forged" }),
    });
    expect((await POST(crossSite, context("projects"))).status).toBe(403);
  });
  it("rejects unknown tables and forged ownership fields", async () => {
    auth.user = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    expect((await GET(request("GET"), context("auth.users"))).status).toBe(404);
    expect((await POST(request("POST", { name: "Test", user_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }), context("projects"))).status).toBe(400);
  });
  it("explains a rejected update instead of a generic error", async () => {
    auth.user = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    const response = await PATCH(request("PATCH", { time_zone: "Not/AZone" }), context("user_preferences"));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Enter a valid time zone, such as Europe/Pristina." });
    expect((await PATCH(request("PATCH", {}), context("user_preferences"))).status).toBe(400);
  });
  it("requires an owned project for child records", async () => {
    auth.user = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    const response = await POST(request("POST", { project_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", title: "Private task" }), context("tasks"));
    expect(response.status).toBe(404);
    const read = await GET(request("GET", undefined, "?project_id=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"), context("tasks"));
    expect(read.status).toBe(404);
  });
});

describe("Add verification note", () => {
  const owner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const project = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const note = { project_id: project, title: "Checked CI run #214", body_markdown: "All jobs passed.", kind: "note", source_key: "verification:dddddddd-dddd-4ddd-8ddd-dddddddddddd" };
  const post = (body: unknown, origin?: string) => new NextRequest("http://localhost:3000/api/data/project_documents", {
    method: "POST",
    headers: { "content-type": "application/json", ...(origin && { origin }) },
    body: JSON.stringify(body),
  });
  const documents = context("project_documents");
  beforeEach(() => { auth.configured = true; auth.user = null; auth.ownedProject = project; auth.projectOwner = owner; auth.inserted = []; auth.counts = {}; auth.counted = []; auth.insertError = null; });

  it("refuses signed-out requests", async () => {
    expect((await POST(post(note), documents)).status).toBe(401);
    expect(auth.inserted).toEqual([]);
  });

  it("refuses a project the user does not own", async () => {
    auth.user = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" };
    expect((await POST(post(note), documents)).status).toBe(404);
    expect(auth.inserted).toEqual([]);
  });

  it("refuses cross-origin requests", async () => {
    auth.user = { id: owner };
    expect((await POST(post(note, "https://other.example"), documents)).status).toBe(403);
    expect(auth.inserted).toEqual([]);
  });

  it("refuses source keys other than a verification tag", async () => {
    auth.user = { id: owner };
    for (const source_key of ["sofra-verification", "verification:x", "sofra-day-3"])
      expect((await POST(post({ ...note, source_key }), documents)).status).toBe(400);
    expect(auth.inserted).toEqual([]);
  });

  it("saves the note for the owner, with the session's user ID", async () => {
    auth.user = { id: owner };
    expect((await POST(post(note, "http://localhost:3000"), documents)).status).toBe(201);
    expect(auth.inserted).toEqual([{ ...note, user_id: owner }]);
  });
});

describe("input limits", () => {
  const owner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const project = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const projects = context("projects");
  beforeEach(() => {
    auth.configured = true;
    auth.user = { id: owner, email: "someone@example.com" };
    auth.ownedProject = project;
    auth.projectOwner = owner;
    auth.inserted = [];
    auth.counts = {};
    auth.counted = [];
    auth.insertError = null;
    vi.stubEnv("DEVTRACK_DEMO_EMAIL", "demo@devtrack.example");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("refuses a new record once the account has reached its limit", async () => {
    auth.counts.projects = recordLimits.projects.account - 1;
    expect((await POST(request("POST", { name: "Last one" }), projects)).status).toBe(201);
    expect(auth.counted).toEqual([["projects", "user_id", owner]]);
    auth.counts.projects = recordLimits.projects.account;
    const response = await POST(request("POST", { name: "One too many" }), projects);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe(`An account can keep up to ${recordLimits.projects.account} projects. Delete one to add another.`);
    expect(auth.inserted).toHaveLength(1);
  });

  it("gives the shared demo lower limits", async () => {
    auth.user = { id: owner, email: "Demo@DevTrack.example" };
    auth.counts.tasks = recordLimits.tasks.demo;
    const response = await POST(request("POST", { project_id: project, title: "Spam" }), context("tasks"));
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain(`The shared demo can keep up to ${recordLimits.tasks.demo} tasks`);
    expect(auth.inserted).toEqual([]);
  });

  it("explains the database's limit error when a race passes the first check", async () => {
    auth.insertError = { code: "54000" };
    const response = await POST(request("POST", { name: "Raced" }), projects);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("Delete one to add another.");
  });

  it("refuses request bodies over the size limit, declared or streamed", async () => {
    const huge = JSON.stringify({ name: "x", description: "y".repeat(maxRequestBytes) });
    const declared = new NextRequest("http://localhost:3000/api/data/projects", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": String(huge.length) },
      body: huge,
    });
    expect((await POST(declared, projects)).status).toBe(413);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let sent = 0; sent <= maxRequestBytes; sent += 65_536) controller.enqueue(new Uint8Array(65_536).fill(32));
        controller.close();
      },
    });
    const streamed = new NextRequest("http://localhost:3000/api/data/projects", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: stream,
      duplex: "half",
    } as ConstructorParameters<typeof NextRequest>[1]);
    expect((await PATCH(streamed, context("profiles"))).status).toBe(413);
    expect(auth.inserted).toEqual([]);
  });

  it("refuses text over each field's maximum length", async () => {
    const cases: [string, Record<string, unknown>][] = [
      ["projects", { name: "x".repeat(81) }],
      ["projects", { name: "ok", description: "x".repeat(301) }],
      ["projects", { name: "ok", stack: "x".repeat(201) }],
      ["projects", { name: "ok", repository_url: `https://github.com/${"x".repeat(500)}` }],
      ["tasks", { project_id: project, title: "x".repeat(161) }],
      ["tasks", { project_id: project, title: "ok", description: "x".repeat(4001) }],
      ["tasks", { project_id: project, title: "ok", sort_order: 2 ** 31 }],
      ["milestones", { project_id: project, title: "ok", description: "x".repeat(4001) }],
      ["development_logs", { project_id: project, title: "ok", body: "x".repeat(12001) }],
      ["project_documents", { project_id: project, title: "ok", body_markdown: "x".repeat(100001) }],
      ["saved_reports", { project_id: project, title: "ok", body_markdown: "x".repeat(100001) }],
      ["saved_reports", { project_id: project, title: "ok", body_markdown: "ok", source_note: "x".repeat(301) }],
    ];
    for (const [resource, body] of cases)
      expect((await POST(request("POST", body), context(resource))).status, `${resource} ${Object.keys(body).at(-1)}`).toBe(400);
    expect((await PATCH(request("PATCH", { display_name: "x".repeat(81) }), context("profiles"))).status).toBe(400);
    expect(auth.inserted).toEqual([]);
  });
});
