"use client";

import { RotateCcw } from "lucide-react";
import { ciStatusLabel, latestCiStatus, type CiStatus } from "@/lib/verification";
import { RunList, useGitHubActivity, when } from "./github-activity";
import { EmptyState, EvidenceTag, Panel } from "./ui";

const statusTone: Record<CiStatus, "success" | "warning" | "cyan" | "neutral"> = {
  passed: "success",
  failed: "warning",
  in_progress: "cyan",
  none: "neutral",
};

// GitHub Actions runs for the project's linked repository, read through the
// same /api/github route as the Overview panel. Nothing is shown unless GitHub
// returns it.
export function CiRuns({ projectId }: { projectId: string }) {
  const { result, error, loading, load } = useGitHubActivity(projectId);
  const activity = result?.state === "ok" ? result.activity : null;
  const status = activity ? latestCiStatus(activity.runs) : null;

  return (
    <Panel
      title="GitHub Actions runs"
      subtitle={activity ? `${activity.repository.fullName} · fetched ${when(activity.fetchedAt)}` : "Read from the linked GitHub repository"}
      action={
        <button className="btn" type="button" onClick={() => void load()} disabled={loading}>
          <RotateCcw size={13} aria-hidden="true" /> {loading ? "Loading…" : "Refresh"}
        </button>
      }
    >
      {loading && !result && !error && (
        <p role="status" className="muted text-[11px]">Loading workflow runs…</p>
      )}
      {error && !loading && <p role="alert" className="blocked text-[11px]">{error}</p>}
      {!loading && result?.state === "no_repository" && (
        <EmptyState compact title="No repository linked" description="Add a GitHub repository URL to this project in Projects to see its GitHub Actions runs." />
      )}
      {!loading && result?.state === "unsupported_repository" && (
        <EmptyState compact title="Repository not supported" description={`Only https://github.com/<owner>/<repository> addresses can be read. This project's address is ${result.repositoryUrl}.`} />
      )}
      {!loading && result?.state === "not_configured" && (
        <EmptyState compact title="GitHub access not configured" description="The server has no GitHub token, so no workflow runs are read. An administrator can set GITHUB_TOKEN in the server environment." />
      )}
      {activity && status && (
        <>
          <p className="mb-3" data-ci-status={status}>
            <EvidenceTag tone={statusTone[status]}>{ciStatusLabel[status].toUpperCase()}</EvidenceTag>
          </p>
          {activity.runs.length ? (
            <RunList runs={activity.runs} />
          ) : (
            <EmptyState compact title="No workflow runs" description="GitHub returned no Actions runs for this repository." />
          )}
        </>
      )}
    </Panel>
  );
}
