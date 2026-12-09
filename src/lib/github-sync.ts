import { useSyncExternalStore } from "react";
import { parseGitHubRepository } from "./github";

// The outcome of the last GitHub fetch per project, recorded by the panels
// that read /api/github. The sidebar only says "Synced" after a fetch for that
// project actually succeeded.
export type SyncOutcome = { state: "ok"; fullName: string } | { state: "failed" };

// Replaced on every change so useSyncExternalStore sees a new snapshot.
let outcomes: ReadonlyMap<string, SyncOutcome> = new Map();
const listeners = new Set<() => void>();

export function recordGitHubSync(projectId: string, outcome: SyncOutcome) {
  outcomes = new Map(outcomes).set(projectId, outcome);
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

// Every recorded outcome, for screens that list several projects.
export function useGitHubSyncOutcomes() {
  return useSyncExternalStore(
    subscribe,
    () => outcomes,
    () => emptyOutcomes,
  );
}
const emptyOutcomes: ReadonlyMap<string, SyncOutcome> = new Map();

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

// The Projects page note: the sidebar's label for each current project with a
// supported repository, or "No live GitHub sync" when there is none.
export function projectsSyncNote(
  projects: { id: string; name: string; repository?: string; archived?: boolean }[],
  configured: boolean,
  outcomes: ReadonlyMap<string, SyncOutcome>,
) {
  const linked = configured
    ? projects.filter((project) => !project.archived && parseGitHubRepository(project.repository))
    : [];
  if (!linked.length) return "No live GitHub sync.";
  return linked
    .map((project) => {
      const label = githubSyncLabel({ configured, repositoryUrl: project.repository, sync: outcomes.get(project.id) });
      return `${project.name}: ${label}.`;
    })
    .join(" ");
}
