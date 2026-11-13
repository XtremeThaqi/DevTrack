import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const auth = vi.hoisted(() => ({ configured: true, user: null as { id: string } | null }));
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured: () => auth.configured }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({
  auth: { getUser: async () => ({ data: { user: auth.user }, error: null }) },
  from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) }),
}) }));

import { GET, POST, PATCH, DELETE } from "./[resource]/route";

const context = (resource: string) => ({ params: Promise.resolve({ resource }) });
const request = (method: string, body?: unknown, query = "") => new NextRequest(`http://localhost:3000/api/data/projects${query}`, { method, ...(body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }) });

describe("data API access boundary", () => {
  beforeEach(() => { auth.configured = true; auth.user = null; });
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
  it("requires an owned project for child records", async () => {
    auth.user = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    const response = await POST(request("POST", { project_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", title: "Private task" }), context("tasks"));
    expect(response.status).toBe(404);
    const read = await GET(request("GET", undefined, "?project_id=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"), context("tasks"));
    expect(read.status).toBe(404);
  });
});
