import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  configured: true,
  error: null as { code?: string; message: string } | null,
  calls: [] as string[],
}));
vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => db.configured,
  getSupabasePublicConfig: () => ({
    url: "https://example.supabase.co",
    key: "sb_publishable_test",
  }),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: (table: string) => ({
      select: (columns: string) => ({
        limit: async (count: number) => {
          db.calls.push(`${table}:${columns}:${count}`);
          return { data: null, error: db.error };
        },
      }),
    }),
  }),
}));

import { GET } from "./route";

describe("health check", () => {
  beforeEach(() => {
    db.configured = true;
    db.error = null;
    db.calls = [];
  });

  it("does one read and returns only a status", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ status: "ok" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(db.calls).toStrictEqual(["projects:id:1"]);
  });

  it("counts Postgres refusing the anonymous role as the database answering", async () => {
    db.error = { code: "42501", message: "permission denied for table projects" };
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ status: "ok" });
  });

  it("returns 503 without details when the database errors", async () => {
    db.error = { message: "connection refused at db.internal:5432" };
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toStrictEqual({ status: "unavailable" });
  });

  it("returns 503 when Supabase is not configured", async () => {
    db.configured = false;
    const response = await GET();
    expect(response.status).toBe(503);
    expect(db.calls).toHaveLength(0);
  });
});
