import { useSyncExternalStore } from "react";
import { parseGitHubRepository } from "./github";

// The outcome of the last GitHub fetch per project, recorded by the panels
// that read /api/github. The sidebar only says "Synced" after a fetch for that
// project actually succeeded.
export type SyncOutcome = { state: "ok"; fullName: string } | { state: "failed" };

const outcomes = new Map<string, SyncOutcome>();
const listeners = new Set<() => void>();

export function recordGitHubSync(projectId: string, outcome: SyncOutcome) {
  outcomes.set(projectId, outcome);
  listeners.forEach((listener) => listener());
}

export function getGitHubSync(projectId: string | undefined) {
  return projectId ? outcomes.get(projectId) : undefined;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useGitHubSync(projectId: string | undefined) {
  return useSyncExternalStore(
    subscribe,
    () => getGitHubSync(projectId),
    () => undefined,
  );
}

export function githubSyncLabel({
  configured,
  repositoryUrl,
  sync,
}: {
  configured: boolean;
  repositoryUrl: string | undefined;
  sync: SyncOutcome | undefined;
}) {
  const repository = configured ? parseGitHubRepository(repositoryUrl) : null;
  if (!repository) return "No live GitHub sync";
  const name = `${repository.owner}/${repository.repo}`;
  // An older fetch for a different repository URL does not count.
  if (sync?.state === "ok" && sync.fullName.toLowerCase() === name.toLowerCase())
    return `Synced from ${sync.fullName}`;
  if (sync?.state === "failed") return `GitHub sync failed · ${name}`;
  return `Linked to ${name} · not synced yet`;
}
