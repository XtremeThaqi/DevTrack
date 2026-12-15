import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({
  configured: true,
  user: null as { id: string } | null,
  project: null as { id: string; repository_url: string | null } | null,
  filters: [] as [string, string][],
}));
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured: () => state.configured }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user }, error: null }) },
    from: () => {
      const query = {
        select: () => query,
        eq: (column: string, value: string) => (state.filters.push([column, value]), query),
        maybeSingle: async () => ({ data: state.project, error: null }),
      };
      return query;
    },
  }),
}));
const github = vi.hoisted(() => ({ fetchRepositoryActivity: vi.fn() }));
vi.mock("@/lib/github", async (original) => ({
  ...(await original<typeof import("@/lib/github")>()),
  fetchRepositoryActivity: github.fetchRepositoryActivity,
}));

import { GET } from "./[projectId]/route";
import { GitHubError } from "@/lib/github";

const projectId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const userId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const call = (id = projectId) =>
  GET(new NextRequest(`http://localhost:3000/api/github/${id}`), { params: Promise.resolve({ projectId: id }) });
const body = async (response: Response) => (await response.json()) as { data?: { state: string }; error?: string };

describe("GitHub activity route", () => {
  beforeEach(() => {
    state.configured = true;
    state.user = { id: userId };
    state.project = { id: projectId, repository_url: "https://github.com/o/r" };
    state.filters = [];
    github.fetchRepositoryActivity.mockReset();
    vi.stubEnv("GITHUB_TOKEN", "server-token");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects bad IDs, missing configuration and missing sessions", async () => {
    expect((await call("not-a-uuid")).status).toBe(400);
    state.configured = false;
    expect((await call()).status).toBe(503);
    state.configured = true;
    state.user = null;
    expect((await call()).status).toBe(401);
    expect(github.fetchRepositoryActivity).not.toHaveBeenCalled();
  });

  it("only reads projects owned by the signed-in user", async () => {
    state.project = null;
    expect((await call()).status).toBe(404);
    expect(state.filters).toEqual([["id", projectId], ["user_id", userId]]);
    expect(github.fetchRepositoryActivity).not.toHaveBeenCalled();
  });

  it("reports missing repository, unsupported URL and missing token without calling GitHub", async () => {
    state.project = { id: projectId, repository_url: null };
    expect((await body(await call())).data?.state).toBe("no_repository");
    state.project = { id: projectId, repository_url: "https://gitlab.com/o/r" };
    expect((await body(await call())).data?.state).toBe("unsupported_repository");
    for (const url of ["https://github.com/../user", "https://169.254.169.254/latest", "https://token@github.com/o/r", "https://github.com:8443/o/r"]) {
      state.project = { id: projectId, repository_url: url };
      expect((await body(await call())).data?.state, url).toBe("unsupported_repository");
    }
    state.project = { id: projectId, repository_url: "https://github.com/o/r" };
    vi.stubEnv("GITHUB_TOKEN", "");
    expect((await body(await call())).data?.state).toBe("not_configured");
    expect(github.fetchRepositoryActivity).not.toHaveBeenCalled();
  });

  it("passes the server token and returns GitHub's data", async () => {
    github.fetchRepositoryActivity.mockResolvedValue({ repository: { fullName: "o/r" }, commits: [], pulls: [], runs: [], fetchedAt: "x" });
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect((await body(response)).data?.state).toBe("ok");
    expect(github.fetchRepositoryActivity).toHaveBeenCalledWith({ owner: "o", repo: "r" }, "server-token");
  });

  it("maps GitHub failures to error responses without leaking the token", async () => {
    github.fetchRepositoryActivity.mockRejectedValue(new GitHubError("rate_limited", "GitHub's rate limit was reached. Try again later."));
    const response = await call();
    expect(response.status).toBe(503);
    const text = JSON.stringify(await body(response));
    expect(text).toContain("rate limit");
    expect(text).not.toContain("server-token");
  });
});
