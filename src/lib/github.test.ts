import { describe, expect, it, vi } from "vitest";
import { GitHubError, fetchRepositoryActivity, parseGitHubRepository, summarizeReviews } from "./github";

describe("parseGitHubRepository", () => {
  it("accepts github.com repository URLs in common shapes", () => {
    const expected = { owner: "XtremeThaqi", repo: "praktika-p2-thaqi" };
    expect(parseGitHubRepository("https://github.com/XtremeThaqi/praktika-p2-thaqi")).toEqual(expected);
    expect(parseGitHubRepository("https://github.com/XtremeThaqi/praktika-p2-thaqi.git")).toEqual(expected);
    expect(parseGitHubRepository("https://github.com/XtremeThaqi/praktika-p2-thaqi/tree/main")).toEqual(expected);
    expect(parseGitHubRepository("https://www.github.com/XtremeThaqi/praktika-p2-thaqi/")).toEqual(expected);
  });

  it("rejects anything that is not an https github.com repository", () => {
    for (const value of [
      null,
      "",
      "not a url",
      "http://github.com/a/b",
      "https://gitlab.com/a/b",
      "https://github.com.evil.example/a/b",
      "https://github.com/onlyowner",
      "https://github.com/a/..",
      "https://github.com/a%2Fb/c",
    ]) expect(parseGitHubRepository(value)).toBeNull();
  });
});

describe("summarizeReviews", () => {
  const review = (login: string, state: string) => ({ user: { login }, state });
  it("uses each reviewer's latest decision", () => {
    expect(summarizeReviews([])).toBe("none");
    expect(summarizeReviews([review("a", "COMMENTED")])).toBe("commented");
    expect(summarizeReviews([review("a", "CHANGES_REQUESTED"), review("a", "APPROVED")])).toBe("approved");
    expect(summarizeReviews([review("a", "APPROVED"), review("b", "CHANGES_REQUESTED")])).toBe("changes_requested");
  });
});

const json = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), { status: 200, ...init });

function githubMock(overrides: Record<string, Response> = {}) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-token");
    for (const [match, response] of Object.entries(overrides)) if (url.includes(match)) return response;
    const path = url.replace("https://api.github.com/repos/o/r", "");
    if (path === "") return json({ full_name: "o/r", html_url: "https://github.com/o/r", private: true, default_branch: "main" });
    if (path.startsWith("/commits")) return json([{ sha: "d55c1fe0123456", html_url: "https://github.com/o/r/commit/d55c1fe", commit: { message: "Fix test safety\n\nDetails", author: { name: "Erblin", date: "2026-11-12T10:00:00Z" } }, author: { login: "XtremeThaqi" } }]);
    if (path.startsWith("/pulls?")) return json([
      { number: 3, title: "Day 3 auth", state: "closed", merged_at: "2026-12-01T09:00:00Z", user: { login: "XtremeThaqi" }, updated_at: "2026-12-01T09:00:00Z", html_url: "https://github.com/o/r/pull/3" },
      { number: 4, title: "Draft", state: "open", draft: true, merged_at: null, user: null, updated_at: "2026-12-02T09:00:00Z", html_url: "https://github.com/o/r/pull/4" },
    ]);
    if (path.startsWith("/pulls/3/reviews")) return json([{ user: { login: "mentor" }, state: "APPROVED" }]);
    if (path.startsWith("/pulls/4/reviews")) return json([]);
    if (path.startsWith("/actions/runs")) return json({ workflow_runs: [{ id: 9, name: "CI", run_number: 12, status: "completed", conclusion: "success", head_branch: "main", event: "push", created_at: "2026-12-01T09:05:00Z", html_url: "https://github.com/o/r/actions/runs/9" }] });
    throw new Error(`unexpected ${url}`);
  });
}

describe("fetchRepositoryActivity", () => {
  it("maps only what GitHub returns", async () => {
    const activity = await fetchRepositoryActivity({ owner: "o", repo: "r" }, "test-token", githubMock() as typeof fetch);
    expect(activity.repository).toEqual({ fullName: "o/r", url: "https://github.com/o/r", private: true, defaultBranch: "main" });
    expect(activity.commits).toEqual([{ sha: "d55c1fe", message: "Fix test safety", author: "XtremeThaqi", date: "2026-11-12T10:00:00Z", url: "https://github.com/o/r/commit/d55c1fe" }]);
    expect(activity.pulls.map((pull) => [pull.number, pull.state, pull.draft, pull.author, pull.review])).toEqual([
      [3, "merged", false, "XtremeThaqi", "approved"],
      [4, "open", true, "Unknown", "none"],
    ]);
    expect(activity.runs[0]).toMatchObject({ name: "CI", runNumber: 12, conclusion: "success", branch: "main" });
  });

  it("turns GitHub failures into clear errors", async () => {
    const attempt = (response: Response) =>
      fetchRepositoryActivity({ owner: "o", repo: "r" }, "test-token", githubMock({ "api.github.com/repos/o/r": response }) as typeof fetch);
    await expect(attempt(json({}, { status: 404 }))).rejects.toMatchObject({ kind: "not_found" });
    await expect(attempt(json({}, { status: 401 }))).rejects.toMatchObject({ kind: "unauthorized" });
    await expect(attempt(json({}, { status: 403, headers: { "x-ratelimit-remaining": "0" } }))).rejects.toMatchObject({ kind: "rate_limited" });
    await expect(attempt(json({}, { status: 500 }))).rejects.toBeInstanceOf(GitHubError);
  });

  it("maps Actions runs field by field, including runs still in progress", async () => {
    const runs = json({ workflow_runs: [
      { id: 21, name: null, run_number: 8, status: "in_progress", conclusion: null, head_branch: null, event: "pull_request", created_at: "2026-12-07T10:00:00Z", html_url: "https://github.com/o/r/actions/runs/21" },
      { id: 20, name: "Tests", run_number: 7, status: "completed", conclusion: "failure", head_branch: "feat/x", event: "push", created_at: "2026-12-06T10:00:00Z", html_url: "https://github.com/o/r/actions/runs/20" },
    ] });
    const activity = await fetchRepositoryActivity({ owner: "o", repo: "r" }, "test-token", githubMock({ "/actions/runs": runs }) as typeof fetch);
    expect(activity.runs).toEqual([
      { id: 21, name: "Workflow", runNumber: 8, status: "in_progress", conclusion: null, branch: null, event: "pull_request", createdAt: "2026-12-07T10:00:00Z", url: "https://github.com/o/r/actions/runs/21" },
      { id: 20, name: "Tests", runNumber: 7, status: "completed", conclusion: "failure", branch: "feat/x", event: "push", createdAt: "2026-12-06T10:00:00Z", url: "https://github.com/o/r/actions/runs/20" },
    ]);
  });
});
