import type { GitHubResult, RepositoryActivity } from "./github";
import { isReviewNote, isVerificationNote } from "./verification";

export type TimelineKind = "pull" | "commit" | "run" | "day" | "task" | "verification" | "review";

export type TimelineItem = {
  id: string;
  kind: TimelineKind;
  source: "github" | "saved";
  title: string;
  // ISO timestamp, or YYYY-MM-DD for records that only carry a day.
  date: string;
  detail: string;
  href: string | null;
};

export const timelineKindLabel: Record<TimelineKind, string> = {
  pull: "Pull request",
  commit: "Commit",
  run: "Workflow run",
  day: "Development day",
  task: "Task",
  verification: "Verification note",
  review: "Review note",
};

export type SavedTimelineRecords = {
  tasks: { id: string; title: string; created_at: string; completed_at: string | null }[];
  development_logs: { id: string; title: string; created_at: string; occurred_on: string | null; source_url: string | null }[];
  project_documents: { id: string; title: string; kind: string; source_key: string | null; created_at: string }[];
};

const dateOnly = /^\d{4}-\d{2}-\d{2}$/;

export function timelineTime(date: string) {
  const time = Date.parse(dateOnly.test(date) ? `${date}T00:00:00Z` : date);
  return Number.isNaN(time) ? null : time;
}

export function formatTimelineDate(date: string) {
  const time = timelineTime(date);
  if (time === null) return "Undated";
  // A day-only record has no time of day; format it in UTC so it never
  // shifts to the previous or next day.
  return dateOnly.test(date)
    ? new Date(time).toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" })
    : new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function safeLink(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function githubTimelineItems(activity: RepositoryActivity): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const pull of activity.pulls) {
    items.push({
      id: `pull:${pull.number}`,
      kind: "pull",
      source: "github",
      title: `#${pull.number} ${pull.title}`,
      date: pull.updatedAt,
      detail: `${pull.state} · ${pull.author}`,
      href: pull.url,
    });
  }
  for (const commit of activity.commits) {
    if (!commit.date) continue;
    items.push({
      id: `commit:${commit.sha}`,
      kind: "commit",
      source: "github",
      title: commit.message.split("\n")[0] || commit.sha,
      date: commit.date,
      detail: `${commit.sha} · ${commit.author}`,
      href: commit.url,
    });
  }
  for (const run of activity.runs) {
    items.push({
      id: `run:${run.id}`,
      kind: "run",
      source: "github",
      title: `${run.name} #${run.runNumber}`,
      date: run.createdAt,
      detail: run.status === "completed" ? (run.conclusion ?? "completed") : run.status.replace(/_/g, " "),
      href: run.url,
    });
  }
  return items;
}

export function savedTimelineItems(records: SavedTimelineRecords): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const log of records.development_logs) {
    items.push({
      id: `day:${log.id}`,
      kind: "day",
      source: "saved",
      title: log.title,
      date: log.occurred_on ?? log.created_at,
      detail: log.occurred_on ? "Work day" : "Saved",
      href: safeLink(log.source_url),
    });
  }
  for (const task of records.tasks) {
    items.push({ id: `task:${task.id}:created`, kind: "task", source: "saved", title: task.title, date: task.created_at, detail: "Created", href: null });
    if (task.completed_at) {
      items.push({ id: `task:${task.id}:completed`, kind: "task", source: "saved", title: task.title, date: task.completed_at, detail: "Completed", href: null });
    }
  }
  for (const document of records.project_documents) {
    const kind = isVerificationNote(document) ? "verification" : isReviewNote(document) ? "review" : null;
    if (!kind) continue;
    items.push({ id: `${kind}:${document.id}`, kind, source: "saved", title: document.title, date: document.created_at, detail: "Saved", href: null });
  }
  return items;
}

// Newest first. Items without a readable date are dropped rather than guessed.
export function mergeTimeline(groups: TimelineItem[][], limit = 30): TimelineItem[] {
  return groups
    .flat()
    .map((item) => ({ item, time: timelineTime(item.date) }))
    .filter((entry): entry is { item: TimelineItem; time: number } => entry.time !== null)
    .sort((a, b) => b.time - a.time || a.item.id.localeCompare(b.item.id))
    .slice(0, limit)
    .map((entry) => entry.item);
}

export type TimelineNote = { tone: "status" | "alert" | "muted"; text: string };

export type TimelineView = {
  items: TimelineItem[];
  githubNote: TimelineNote | null;
  savedNote: TimelineNote | null;
  emptyMessage: string | null;
};

export function timelineView({
  saved,
  savedError,
  github,
}: {
  saved: SavedTimelineRecords;
  savedError?: string;
  github: { result: GitHubResult | null; error: string; loading: boolean };
}): TimelineView {
  let githubItems: TimelineItem[] = [];
  let githubNote: TimelineNote | null = null;
  const result = github.result;

  if (github.loading && !result) githubNote = { tone: "status", text: "Loading GitHub activity…" };
  else if (github.error) githubNote = { tone: "alert", text: `GitHub activity could not be loaded: ${github.error}` };
  else if (!result) githubNote = null;
  else if (result.state === "ok") githubItems = githubTimelineItems(result.activity);
  else if (result.state === "no_repository") githubNote = { tone: "muted", text: "No repository linked, so no GitHub activity is shown." };
  else if (result.state === "unsupported_repository") githubNote = { tone: "muted", text: "The linked repository address is not a supported GitHub URL, so no GitHub activity is shown." };
  else githubNote = { tone: "muted", text: "GitHub access is not configured on the server, so no GitHub activity is shown." };

  const savedNote: TimelineNote | null = savedError
    ? { tone: "alert", text: `Saved records could not be loaded: ${savedError}` }
    : null;
  const items = mergeTimeline([savedError ? [] : savedTimelineItems(saved), githubItems]);
  const emptyMessage = items.length
    ? null
    : github.loading && !result
      ? null
      : "No dated activity yet. Saved development days, tasks, verification and review notes, and GitHub activity will appear here.";

  return { items, githubNote, savedNote, emptyMessage };
}
