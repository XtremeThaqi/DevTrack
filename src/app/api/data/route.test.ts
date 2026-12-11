import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const auth = vi.hoisted(() => ({ configured: true, user: null as { id: string } | null, ownedProject: null as string | null, projectOwner: null as string | null, inserted: [] as unknown[] }));
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured: () => auth.configured }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({
  auth: { getUser: async () => ({ data: { user: auth.user }, error: null }) },
  from: () => ({
    select: () => ({ eq: (_: string, projectId: string) => ({ eq: (__: string, userId: string) => ({ maybeSingle: async () => ({ data: projectId === auth.ownedProject && userId === auth.projectOwner ? { id: projectId } : null }) }) }) }),
    insert: (row: unknown) => (auth.inserted.push(row), { select: () => ({ single: async () => ({ data: row, error: null }) }) }),
  }),
}) }));

import { GET, POST, PATCH, DELETE } from "./[resource]/route";

const context = (resource: string) => ({ params: Promise.resolve({ resource }) });
const request = (method: string, body?: unknown, query = "") => new NextRequest(`http://localhost:3000/api/data/projects${query}`, { method, ...(body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }) });

describe("data API access boundary", () => {
  beforeEach(() => { auth.configured = true; auth.user = null; auth.ownedProject = null; auth.projectOwner = null; auth.inserted = []; });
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
  beforeEach(() => { auth.configured = true; auth.user = null; auth.ownedProject = project; auth.projectOwner = owner; auth.inserted = []; });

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
