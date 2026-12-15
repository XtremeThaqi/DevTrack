// Read-only GitHub access for project repositories. Used only by the server
// route in src/app/api/github; the token comes from the server-side
// GITHUB_TOKEN variable and never reaches the browser. Everything returned
// here is copied from GitHub's responses — nothing is inferred or invented.

export type Repository = { owner: string; repo: string };

export type CommitSummary = {
  sha: string;
  message: string;
  author: string;
  date: string | null;
  url: string;
};

export type ReviewState = "approved" | "changes_requested" | "commented" | "none";

export type PullSummary = {
  number: number;
  title: string;
  state: "open" | "closed" | "merged";
  draft: boolean;
  author: string;
  updatedAt: string;
  url: string;
  review: ReviewState;
};

export type RunSummary = {
  id: number;
  name: string;
  runNumber: number;
  status: string;
  conclusion: string | null;
  branch: string | null;
  event: string;
  createdAt: string;
  url: string;
};

export type RepositoryActivity = {
  repository: { fullName: string; url: string; private: boolean; defaultBranch: string };
  commits: CommitSummary[];
  pulls: PullSummary[];
  runs: RunSummary[];
  fetchedAt: string;
};

export type GitHubResult =
  | { state: "ok"; activity: RepositoryActivity }
  | { state: "no_repository" }
  | { state: "unsupported_repository"; repositoryUrl: string }
  | { state: "not_configured" };

export type GitHubErrorKind = "unauthorized" | "not_found" | "rate_limited" | "unavailable";

export class GitHubError extends Error {
  constructor(public kind: GitHubErrorKind, message: string) {
    super(message);
  }
}

// GitHub owners are letters, digits, hyphens (and underscores for managed
// users), never starting with a symbol; repositories may also contain dots.
// Neither can be "." or "..", so a name can never climb out of /repos/.
const ownerPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const repoPattern = /^[A-Za-z0-9_.-]{1,100}$/;

// Accepts https://github.com/<owner>/<repo>, with an optional ".git" suffix,
// trailing slash, or deeper path (for example /tree/main). Anything else,
// including credentials, a port or another host, is not a repository link.
export function parseGitHubRepository(value: string | null | undefined): Repository | null {
  if (!value || value.length > 500 || /[\u0000-\u0020\u007f\\]/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !["github.com", "www.github.com"].includes(url.hostname)) return null;
  if (url.username || url.password || url.port) return null;
  const [owner, rawRepo] = url.pathname.split("/").filter(Boolean);
  const repo = rawRepo?.replace(/\.git$/, "");
  if (!owner || !repo || !ownerPattern.test(owner) || !repoPattern.test(repo) || repo === "." || repo === "..") return null;
  return { owner, repo };
}

const LIMIT = 10;
const API = "https://api.github.com";
const MAX_REDIRECTS = 3;

type Fetch = typeof fetch;

// Every request goes to api.github.com, and so does every redirect it
// follows (GitHub redirects renamed repositories to /repositories/<id>).
// A redirect anywhere else is refused, so the token never leaves GitHub's API.
function apiUrl(path: string, base = API): URL | null {
  let url: URL;
  try {
    url = new URL(path, base);
  } catch {
    return null;
  }
  return url.origin === API && !url.username && !url.password ? url : null;
}

async function github<T>(path: string, token: string, fetchImpl: Fetch): Promise<T> {
  let url = apiUrl(path);
  let response: Response | undefined;
  for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
    try {
      response = await fetchImpl(url, {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "DevTrack",
        },
        cache: "no-store",
        redirect: "manual",
      });
    } catch {
      throw new GitHubError("unavailable", "GitHub could not be reached.");
    }
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get("location");
    url = location ? apiUrl(location, url.href) : null;
    response = undefined;
  }
  if (!response) throw new GitHubError("unavailable", "GitHub redirected the request somewhere DevTrack does not follow.");
  if (response.ok) return (await response.json()) as T;
  if (response.status === 401)
    throw new GitHubError("unauthorized", "The server's GitHub token was rejected.");
  if (response.status === 404)
    throw new GitHubError("not_found", "Repository not found, or the server's GitHub token cannot access it.");
  if (response.status === 403 || response.status === 429) {
    if (response.headers.get("x-ratelimit-remaining") === "0" || response.status === 429)
      throw new GitHubError("rate_limited", "GitHub's rate limit was reached. Try again later.");
    throw new GitHubError("unauthorized", "The server's GitHub token does not have access to this repository.");
  }
  throw new GitHubError("unavailable", `GitHub returned an error (${response.status}).`);
}

type ApiRepo = { full_name: string; html_url: string; private: boolean; default_branch: string };
type ApiCommit = {
  sha: string;
  html_url: string;
  commit: { message: string; author: { name?: string; date?: string } | null };
  author: { login: string } | null;
};
type ApiPull = {
  number: number;
  title: string;
  state: "open" | "closed";
  draft?: boolean;
  merged_at: string | null;
  user: { login: string } | null;
  updated_at: string;
  html_url: string;
};
type ApiReview = { user: { login: string } | null; state: string; submitted_at?: string };
type ApiRuns = {
  workflow_runs: {
    id: number;
    name: string | null;
    run_number: number;
    status: string;
    conclusion: string | null;
    head_branch: string | null;
    event: string;
    created_at: string;
    html_url: string;
  }[];
};

// GitHub keeps every review; a reviewer's latest decisive review counts.
export function summarizeReviews(reviews: ApiReview[]): ReviewState {
  if (!reviews.length) return "none";
  const latest = new Map<string, string>();
  for (const review of reviews) {
    if (review.state === "COMMENTED" || review.state === "PENDING") continue;
    latest.set(review.user?.login ?? "unknown", review.state);
  }
  const states = [...latest.values()];
  if (states.includes("CHANGES_REQUESTED")) return "changes_requested";
  if (states.includes("APPROVED")) return "approved";
  return "commented";
}

export async function fetchRepositoryActivity(
  { owner, repo }: Repository,
  token: string,
  fetchImpl: Fetch = fetch,
): Promise<RepositoryActivity> {
  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const meta = await github<ApiRepo>(base, token, fetchImpl);
  const [commits, pulls, runs] = await Promise.all([
    github<ApiCommit[]>(`${base}/commits?per_page=${LIMIT}`, token, fetchImpl),
    github<ApiPull[]>(`${base}/pulls?state=all&sort=updated&direction=desc&per_page=${LIMIT}`, token, fetchImpl),
    github<ApiRuns>(`${base}/actions/runs?per_page=${LIMIT}`, token, fetchImpl),
  ]);
  const reviews = await Promise.all(
    pulls.map((pull) => github<ApiReview[]>(`${base}/pulls/${pull.number}/reviews?per_page=100`, token, fetchImpl)),
  );
  return {
    repository: {
      fullName: meta.full_name,
      url: meta.html_url,
      private: meta.private,
      defaultBranch: meta.default_branch,
    },
    commits: commits.map((item) => ({
      sha: item.sha.slice(0, 7),
      message: item.commit.message.split("\n")[0],
      author: item.author?.login ?? item.commit.author?.name ?? "Unknown",
      date: item.commit.author?.date ?? null,
      url: item.html_url,
    })),
    pulls: pulls.map((pull, index) => ({
      number: pull.number,
      title: pull.title,
      state: pull.merged_at ? "merged" : pull.state,
      draft: Boolean(pull.draft),
      author: pull.user?.login ?? "Unknown",
      updatedAt: pull.updated_at,
      url: pull.html_url,
      review: summarizeReviews(reviews[index]),
    })),
    runs: runs.workflow_runs.map((run) => ({
      id: run.id,
      name: run.name ?? "Workflow",
      runNumber: run.run_number,
      status: run.status,
      conclusion: run.conclusion,
      branch: run.head_branch,
      event: run.event,
      createdAt: run.created_at,
      url: run.html_url,
    })),
    fetchedAt: new Date().toISOString(),
  };
}
