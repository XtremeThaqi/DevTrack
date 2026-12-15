import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({ user: null as { id: string; email: string } | null, rpcCalls: 0 }));
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured: () => true }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    rpc: async () => (state.rpcCalls++, { data: { projects: 1 }, error: null }),
  }),
}));

import { GET } from "./route";
import { POST as importSofra } from "../seed-sofra/route";

const env = { ...process.env };
const demo = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", email: "demo@devtrack.example" };
const member = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", email: "someone@example.org" };
const sofraRequest = () => new NextRequest("http://localhost:3000/api/seed-sofra", { method: "POST" });

beforeEach(() => {
  state.user = null;
  state.rpcCalls = 0;
  process.env.DEVTRACK_DEMO_EMAIL = demo.email;
  delete process.env.DEVTRACK_SOFRA_IMPORT;
  delete process.env.GITHUB_TOKEN;
});
afterEach(() => {
  process.env = { ...env };
});

describe("GET /api/account", () => {
  it("requires a session", async () => {
    expect((await GET()).status).toBe(401);
  });

  it("flags the demo and never offers it the Sofra import", async () => {
    process.env.DEVTRACK_SOFRA_IMPORT = "enabled";
    state.user = demo;
    expect(await (await GET()).json()).toEqual({ data: { demo: true, sofraImport: false, github: false } });
    state.user = member;
    expect(await (await GET()).json()).toEqual({ data: { demo: false, sofraImport: true, github: false } });
  });

  it("hides the Sofra import unless it is enabled", async () => {
    state.user = member;
    expect(await (await GET()).json()).toEqual({ data: { demo: false, sofraImport: false, github: false } });
  });

  it("says whether GitHub can be read, without returning the token", async () => {
    state.user = member;
    process.env.GITHUB_TOKEN = "github_pat_example";
    const body = await (await GET()).text();
    expect(JSON.parse(body)).toEqual({ data: { demo: false, sofraImport: false, github: true } });
    expect(body).not.toContain("github_pat_example");
  });
});

describe("POST /api/seed-sofra", () => {
  it("is unavailable unless the import is enabled", async () => {
    state.user = member;
    expect((await importSofra(sofraRequest())).status).toBe(404);
    expect(state.rpcCalls).toBe(0);
  });

  it("refuses the shared demo even when enabled", async () => {
    process.env.DEVTRACK_SOFRA_IMPORT = "enabled";
    state.user = demo;
    expect((await importSofra(sofraRequest())).status).toBe(403);
    expect(state.rpcCalls).toBe(0);
  });

  it("imports for a signed-in member when enabled", async () => {
    process.env.DEVTRACK_SOFRA_IMPORT = "enabled";
    state.user = member;
    expect((await importSofra(sofraRequest())).status).toBe(200);
    expect(state.rpcCalls).toBe(1);
  });
});
