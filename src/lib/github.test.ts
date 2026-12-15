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

  it("rejects odd URLs that could aim the server's request elsewhere", () => {
    for (const value of [
      "https://github.com/../user",
      "https://github.com/%2e%2e/user",
      "https://github.com/./r",
      "https://github.com/../../evil.example/x",
      "https://github.com/a%2F..%2F..%2Fuser/r",
      "https://github.com/-a/r",
      "https://github.com/.a/r",
      "https://github.com/a/r%3F",
      "https://github.com/a/r%23x",
      "https://github.com/a/.git",
      "https://user:pass@github.com/a/r",
      "https://token@github.com/a/r",
      "https://github.com:8443/a/r",
      "https://github.com@evil.example/a/r",
      "https://evil.example\\@github.com/a/r",
      "https://github.com\\evil.example/a/r",
      "https://api.github.com/repos/a/r",
      "https://raw.githubusercontent.com/a/r",
      "https://gist.github.com/a/r",
      "https://github.com./a/r",
      "https://127.0.0.1/a/r",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost/a/r",
      "https://xn--github-.com/a/r",
      "https://github.com/a /r",
      "https://github.com/a/r\n",
      "https://github.com/a/r\u0000",
      " https://github.com/a/r",
      "javascript://github.com/a/r",
      "file://github.com/a/r",
      `https://github.com/${"a".repeat(101)}/r`,
      `https://github.com/a/${"r".repeat(501)}`,
    ]) expect(parseGitHubRepository(value), value).toBeNull();
  });

  it("keeps names that GitHub allows", () => {
    expect(parseGitHubRepository("https://github.com/a-b_c/r.e-p_o")).toEqual({ owner: "a-b_c", repo: "r.e-p_o" });
    expect(parseGitHubRepository("https://GitHub.com/O/R?tab=readme#top")).toEqual({ owner: "O", repo: "R" });
    expect(parseGitHubRepository("https://github.com:443/o/r")).toEqual({ owner: "o", repo: "r" });
  });
});

describe("requests stay on api.github.com", () => {
  it("sends every request, with the token, only to the parsed repository on api.github.com", async () => {
    const fetchMock = githubMock();
    await fetchRepositoryActivity({ owner: "o", repo: "r" }, "test-token", fetchMock as typeof fetch);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(0);
    for (const [input, init] of fetchMock.mock.calls) {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://api.github.com");
      expect(url.pathname.startsWith("/repos/o/r")).toBe(true);
      expect(init?.redirect).toBe("manual");
    }
  });

  it("follows GitHub's redirect for a renamed repository", async () => {
    const moved = new Response(null, { status: 301, headers: { location: "https://api.github.com/repositories/42" } });
    const fetchMock = githubMock({
      "/repositories/42": json({ full_name: "o/renamed", html_url: "https://github.com/o/renamed", private: false, default_branch: "main" }),
    });
    // Only the metadata request (exact path) is redirected here.
    const calls: string[] = [];
    const wrapped = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      calls.push(String(input));
      if (String(input) === "https://api.github.com/repos/o/r") return moved.clone();
      return fetchMock(input, init);
    });
    const activity = await fetchRepositoryActivity({ owner: "o", repo: "r" }, "test-token", wrapped as typeof fetch);
    expect(activity.repository.fullName).toBe("o/renamed");
    expect(calls).toContain("https://api.github.com/repositories/42");
  });

  it("refuses a redirect to any other host, and never sends the token there", async () => {
    for (const location of [
      "https://evil.example/steal",
      "http://api.github.com/repos/o/r",
      "//evil.example/x",
      "https://api.github.com.evil.example/x",
      "https://user:pass@api.github.com/x",
      "javascript:alert(1)",
    ]) {
      const seen: string[] = [];
      const fetchMock = vi.fn(async (input: string | URL | Request) => {
        seen.push(String(input));
        return new Response(null, { status: 302, headers: { location } });
      });
      await expect(
        fetchRepositoryActivity({ owner: "o", repo: "r" }, "test-token", fetchMock as typeof fetch),
        location,
      ).rejects.toMatchObject({ kind: "unavailable" });
      expect(seen, location).toEqual(["https://api.github.com/repos/o/r"]);
    }
  });

  it("stops after a few redirects", async () => {
    let hops = 0;
    const fetchMock = vi.fn(async () => new Response(null, { status: 301, headers: { location: `/repositories/${++hops}` } }));
    await expect(fetchRepositoryActivity({ owner: "o", repo: "r" }, "test-token", fetchMock as typeof fetch)).rejects.toMatchObject({ kind: "unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(4);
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
