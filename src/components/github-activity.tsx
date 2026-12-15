"use client";

import { useCallback, useEffect, useState } from "react";
import { GitCommitHorizontal, GitPullRequest, Github, PlayCircle, RotateCcw } from "lucide-react";
import { recordGitHubSync } from "@/lib/github-sync";
import { formatDayTime } from "@/lib/dates";
import type { GitHubResult, PullSummary, ReviewState, RunSummary } from "@/lib/github";
import { ciStatusLabel, latestCiStatus, type CiStatus } from "@/lib/verification";
import { EmptyState, EvidenceTag, ExternalLink, Panel } from "./ui";

type Tone = "neutral" | "success" | "warning" | "cyan";

const ciTone: Record<CiStatus, Tone> = { passed: "success", failed: "warning", in_progress: "cyan", none: "neutral" };
const pullTone: Record<PullSummary["state"], Tone> = { open: "cyan", merged: "success", closed: "neutral" };
const reviewLabel: Record<ReviewState, string> = {
  approved: "Approved",
  changes_requested: "Changes requested",
  commented: "Commented",
  none: "No reviews",
};

export function runLabel(run: RunSummary): { text: string; tone: Tone } {
  if (run.status !== "completed") return { text: run.status.replace(/_/g, " ").toUpperCase(), tone: "cyan" };
  if (run.conclusion === "success") return { text: "SUCCESS", tone: "success" };
  if (run.conclusion === "failure" || run.conclusion === "timed_out") return { text: run.conclusion.replace(/_/g, " ").toUpperCase(), tone: "warning" };
  return { text: (run.conclusion ?? "unknown").replace(/_/g, " ").toUpperCase(), tone: "neutral" };
}

// GitHub times keep the time of day: runs and the fetch happen many times a day.
export const when = (value: string | null) => formatDayTime(value) ?? "Undated";

// One request to the server route, which holds the token and checks project
// ownership. With enabled false (the server has no GitHub token) nothing is
// requested and nothing is shown.
export function useGitHubActivity(projectId: string, enabled = true) {
  const [result, setResult] = useState<GitHubResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(enabled);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/github/${projectId}`, { cache: "no-store" });
      const body = (await response.json().catch(() => ({}))) as { data?: GitHubResult; error?: string };
      if (!response.ok || !body.data) throw new Error(body.error ?? "Could not read repository activity.");
      setResult(body.data);
      recordGitHubSync(
        projectId,
        body.data.state === "ok" ? { state: "ok", fullName: body.data.activity.repository.fullName } : { state: "failed" },
      );
    } catch (cause) {
      recordGitHubSync(projectId, { state: "failed" });
      setResult(null);
      setError(cause instanceof Error ? cause.message : "Could not read repository activity.");
    } finally {
      setLoading(false);
    }
  }, [projectId, enabled]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return { result, error, loading: enabled && loading, load };
}

export function RunList({ runs }: { runs: RunSummary[] }) {
  return (
    <ol className="rule-list">
      {runs.map((run) => {
        const label = runLabel(run);
        return (
          <li key={run.id}>
            <PlayCircle size={14} className="muted mt-0.5 flex-none" aria-hidden="true" />
            <div className="min-w-0">
              <strong><ExternalLink href={run.url}>{run.name} #{run.runNumber}</ExternalLink></strong>
              <p>{run.branch ?? "No branch"} · {run.event} · {when(run.createdAt)}</p>
            </div>
            <span className="ml-auto flex-none"><EvidenceTag tone={label.tone}>{label.text}</EvidenceTag></span>
          </li>
        );
      })}
    </ol>
  );
}

export type GitHubActivityState = ReturnType<typeof useGitHubActivity>;

// Renders state from useGitHubActivity, so a parent that also needs the data
// (the Overview timeline) shares one request instead of making a second.
export function GitHubActivity({ github }: { github: GitHubActivityState }) {
  const { result, error, loading, load } = github;

  const activity = result?.state === "ok" ? result.activity : null;
  const refresh = (
    <button className="btn" type="button" onClick={() => void load()} disabled={loading}>
      <RotateCcw size={13} aria-hidden="true" /> {loading ? "Loading…" : "Refresh"}
    </button>
  );

  return (
    <section className="mt-5" aria-labelledby="github-activity-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="github-activity-heading" className="flex items-center gap-2 text-[13px] font-semibold">
            <Github size={15} aria-hidden="true" /> Repository activity
          </h2>
          <p className="muted mt-1 text-[10.5px]">
            {activity
              ? <>Read from GitHub · {activity.repository.fullName} · fetched {when(activity.fetchedAt)}</>
              : "Read-only data from GitHub. Nothing is shown unless GitHub returns it."}
          </p>
        </div>
        {(activity || error) && refresh}
      </div>

      {loading && !activity && (
        <p role="status" className="muted text-[11px]">Loading repository activity…</p>
      )}

      {error && !loading && (
        <p role="alert" className="blocked text-[11px]">{error}</p>
      )}

      {!loading && result?.state === "no_repository" && (
        <Panel>
          <EmptyState compact title="No repository linked" description="Add a GitHub repository URL to this project in Projects to see its commits, pull requests and workflow runs." />
        </Panel>
      )}
      {!loading && result?.state === "unsupported_repository" && (
        <Panel>
          <EmptyState compact title="Repository not supported" description={`Only https://github.com/<owner>/<repository> addresses can be read. This project's address is ${result.repositoryUrl}.`} />
        </Panel>
      )}
      {!loading && result?.state === "not_configured" && (
        <Panel>
          <EmptyState compact title="GitHub access not configured" description="The server has no GitHub token, so no repository data is read. An administrator can set GITHUB_TOKEN in the server environment." />
        </Panel>
      )}

      {activity && (
        <div className="dashboard-grid">
          <div className="dashboard-stack">
            <Panel title="Pull requests" subtitle={`Latest ${activity.pulls.length} by update time`}>
              {activity.pulls.length ? (
                <ol className="rule-list">
                  {activity.pulls.map((pull) => (
                    <li key={pull.number}>
                      <GitPullRequest size={14} className="muted mt-0.5 flex-none" aria-hidden="true" />
                      <div className="min-w-0">
                        <strong><ExternalLink href={pull.url}>#{pull.number} {pull.title}</ExternalLink></strong>
                        <p>
                          {pull.author} · updated {when(pull.updatedAt)} · {reviewLabel[pull.review]}
                        </p>
                      </div>
                      <span className="ml-auto flex flex-none gap-1">
                        {pull.draft && <EvidenceTag>DRAFT</EvidenceTag>}
                        <EvidenceTag tone={pullTone[pull.state]}>{pull.state.toUpperCase()}</EvidenceTag>
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState compact title="No pull requests" description="GitHub returned no pull requests for this repository." />
              )}
            </Panel>
            <Panel title="Recent commits" subtitle={`Default branch · ${activity.repository.defaultBranch}`}>
              {activity.commits.length ? (
                <ol className="rule-list">
                  {activity.commits.map((commit) => (
                    <li key={commit.sha}>
                      <GitCommitHorizontal size={14} className="muted mt-0.5 flex-none" aria-hidden="true" />
                      <div className="min-w-0">
                        <strong className="truncate">{commit.message}</strong>
                        <p>
                          <ExternalLink href={commit.url}><span className="mono">{commit.sha}</span></ExternalLink> · {commit.author}
                        </p>
                      </div>
                      <time dateTime={commit.date ?? undefined}>{when(commit.date)}</time>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState compact title="No commits" description="GitHub returned no commits for the default branch." />
              )}
            </Panel>
          </div>
          <Panel title="Workflow runs" subtitle="GitHub Actions">
            {activity.runs.length ? (
              <>
                <p className="mb-3" data-ci-status={latestCiStatus(activity.runs)}>
                  <EvidenceTag tone={ciTone[latestCiStatus(activity.runs)]}>{ciStatusLabel[latestCiStatus(activity.runs)].toUpperCase()}</EvidenceTag>
                </p>
                <RunList runs={activity.runs} />
              </>
            ) : (
              <EmptyState compact title="No workflow runs" description="GitHub returned no Actions runs for this repository." />
            )}
          </Panel>
        </div>
      )}
    </section>
  );
}
