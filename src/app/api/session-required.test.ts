/// <reference types="vite/client" />
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Every API route handler refuses a request without a session, except the
// public keep-alive. A new route fails this test until it is added here.
vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getSupabasePublicConfig: () => ({ url: "https://example.supabase.co", key: "sb_publishable_test" }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null }, error: { message: "Auth session missing!" } }) },
    from: () => { throw new Error("queried the database without a session"); },
    rpc: () => { throw new Error("called a function without a session"); },
  }),
}));

const publicRoutes = new Set(["health"]);
const root = join(process.cwd(), "src/app/api");
function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? routeFiles(join(dir, entry.name)) : entry.name === "route.ts" ? [join(dir, entry.name)] : [],
  );
}
// Bundled by Vite, so each route module can be loaded by its path.
const modules = import.meta.glob("./**/route.ts");
const routes = routeFiles(root).map((file) => relative(root, file).replaceAll("\\", "/").replace(/\/route\.ts$/, ""));
const methods = ["GET", "POST", "PATCH", "PUT", "DELETE"] as const;
const params = { resource: "projects", projectId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };

describe("API routes require a session", () => {
  it("knows every route", () => {
    expect(routes.sort()).toEqual(["account", "data/[resource]", "github/[projectId]", "health", "seed-sofra", "summary"]);
  });

  for (const route of routes.filter((name) => !publicRoutes.has(name))) {
    it(`${route} answers 401 to every method when signed out`, async () => {
      const handlers = (await modules[`./${route}/route.ts`]()) as Record<string, (request: NextRequest, context: unknown) => Promise<Response>>;
      const exported = methods.filter((method) => typeof handlers[method] === "function");
      expect(exported.length).toBeGreaterThan(0);
      for (const method of exported) {
        const request = new NextRequest(`http://localhost:3000/api/${route}?id=${params.projectId}&project_id=${params.projectId}`, {
          method,
          ...(method !== "GET" && method !== "DELETE" && { body: JSON.stringify({ name: "x" }), headers: { "content-type": "application/json" } }),
        });
        const response = await handlers[method](request, { params: Promise.resolve(params) });
        expect(response.status, `${method} /api/${route}`).toBe(401);
      }
    });
  }
});
