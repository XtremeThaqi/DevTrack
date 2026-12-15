import { beforeEach, describe, expect, it, vi } from "vitest";

type Filter = [string, string];
const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  counts: {} as Record<string, number>,
  failColumn: "",
  queries: [] as { table: string; filters: Filter[]; options: unknown }[],
}));
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured: () => true }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user }, error: state.user ? null : { message: "no session" } }) },
    from: (table: string) => {
      const query = { table, filters: [] as Filter[], options: undefined as unknown };
      state.queries.push(query);
      const builder = {
        select: (_columns: string, options: unknown) => ((query.options = options), builder),
        eq: (column: string, value: string) => {
          query.filters.push([column, value]);
          return query.filters.length === 2 ? Promise.resolve(
            value === state.failColumn
              ? { count: null, error: { message: "boom" } }
              : { count: state.counts[value] ?? 0, error: null },
          ) : builder;
        },
      };
      return builder;
    },
  }),
}));

import { GET } from "./route";

const user = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
beforeEach(() => {
  state.user = null;
  state.counts = {};
  state.failColumn = "";
  state.queries = [];
});

describe("GET /api/summary", () => {
  it("requires a session and queries nothing without one", async () => {
    expect((await GET()).status).toBe(401);
    expect(state.queries).toHaveLength(0);
  });

  it("counts the user's tasks per board column, without reading rows", async () => {
    state.user = user;
    state.counts = { Planned: 3, "In Progress": 2, Verified: 5 };
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      data: { tasks: { Planned: 3, "In Progress": 2, Blocked: 0, Verified: 5, Deferred: 0 } },
    });
    expect(state.queries).toHaveLength(5);
    for (const query of state.queries) {
      expect(query.table).toBe("tasks");
      expect(query.options).toEqual({ count: "exact", head: true });
      expect(query.filters[0]).toEqual(["user_id", user.id]);
    }
  });

  it("fails closed when a count fails", async () => {
    state.user = user;
    state.failColumn = "Blocked";
    const response = await GET();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not load the summary." });
  });
});
