import { describe, expect, it } from "vitest";
import type { GitHubResult, RepositoryActivity } from "./github";
import {
  githubTimelineItems,
  mergeTimeline,
  savedTimelineItems,
  timelineTime,
  timelineView,
  type SavedTimelineRecords,
} from "./timeline";

const noSaved: SavedTimelineRecords = { tasks: [], development_logs: [], project_documents: [] };

const saved: SavedTimelineRecords = {
  tasks: [
    { id: "t1", title: "Write tests", created_at: "2026-12-01T09:00:00Z", completed_at: "2026-12-03T10:00:00Z" },
    { id: "t2", title: "Plan release", created_at: "2026-12-02T09:00:00Z", completed_at: null },
  ],
  development_logs: [
    { id: "l1", title: "Day 4", created_at: "2026-12-09T08:00:00Z", occurred_on: "2026-12-04", source_url: "https://example.com/evidence" },
    { id: "l2", title: "Undated day", created_at: "2026-11-30T08:00:00Z", occurred_on: null, source_url: "javascript:alert(1)" },
  ],
  project_documents: [
    { id: "d1", title: "CI #214 passed", kind: "note", source_key: "verification:4a0f7b52-8b3c-4d7e-9f10-2c3d4e5f6a7b", created_at: "2026-12-05T12:00:00Z" },
    { id: "d2", title: "Code review", kind: "review", source_key: null, created_at: "2026-12-06T12:00:00Z" },
    { id: "d3", title: "API notes", kind: "api", source_key: null, created_at: "2026-12-07T12:00:00Z" },
  ],
};

const activity: RepositoryActivity = {
  repository: { fullName: "octo/repo", url: "https://github.com/octo/repo", private: false, defaultBranch: "main" },
  commits: [
    { sha: "abc1234", message: "Fix build\n\nLonger body", author: "octo", date: "2026-12-08T15:00:00Z", url: "https://github.com/octo/repo/commit/abc1234" },
    { sha: "def5678", message: "No date", author: "octo", date: null, url: "https://github.com/octo/repo/commit/def5678" },
  ],
  pulls: [
    { number: 7, title: "Add timeline", state: "merged", draft: false, author: "octo", updatedAt: "2026-12-09T21:21:39Z", url: "https://github.com/octo/repo/pull/7", review: "none" },
  ],
  runs: [
    { id: 214, name: "CI", runNumber: 214, status: "completed", conclusion: "success", branch: "main", event: "push", createdAt: "2026-12-09T21:22:00Z", url: "https://github.com/octo/repo/actions/runs/214" },
  ],
  fetchedAt: "2026-12-09T22:00:00Z",
};

const ok: GitHubResult = { state: "ok", activity };
const idle = { result: null, error: "", loading: false };

describe("savedTimelineItems", () => {
  it("includes development days, task events, verification and review notes, and skips other documents", () => {
    const ids = savedTimelineItems(saved).map((item) => item.id).sort();
    expect(ids).toEqual(
      ["day:l1", "day:l2", "review:d2", "task:t1:completed", "task:t1:created", "task:t2:created", "verification:d1"].sort(),
    );
  });

  it("uses the work day when there is one, and only keeps http(s) evidence links", () => {
    const items = savedTimelineItems(saved);
    const day = items.find((item) => item.id === "day:l1");
    const undated = items.find((item) => item.id === "day:l2");
    expect(day).toMatchObject({ date: "2026-12-04", href: "https://example.com/evidence" });
    expect(undated).toMatchObject({ date: "2026-11-30T08:00:00Z", href: null });
  });
});

describe("githubTimelineItems", () => {
  it("maps pull requests, commits and runs with their GitHub links, and skips undated commits", () => {
    const items = githubTimelineItems(activity);
    expect(items.map((item) => item.id)).toEqual(["pull:7", "commit:abc1234", "run:214"]);
    expect(items.find((item) => item.kind === "commit")).toMatchObject({ title: "Fix build", href: activity.commits[0].url });
    expect(items.find((item) => item.kind === "run")).toMatchObject({ title: "CI #214", detail: "success" });
  });
});

describe("mergeTimeline", () => {
  it("sorts both sources together, newest first", () => {
    const merged = mergeTimeline([savedTimelineItems(saved), githubTimelineItems(activity)]);
    const times = merged.map((item) => timelineTime(item.date)!);
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(merged.map((item) => item.id).slice(0, 4)).toEqual(["run:214", "pull:7", "commit:abc1234", "review:d2"]);
    expect(merged.at(-1)?.id).toBe("day:l2");
  });

  it("drops items whose date cannot be read and respects the limit", () => {
    const bad = { ...savedTimelineItems(saved)[0], id: "bad", date: "not a date" };
    const merged = mergeTimeline([[bad], githubTimelineItems(activity)], 2);
    expect(merged.map((item) => item.id)).toEqual(["run:214", "pull:7"]);
  });

  it("breaks ties by id so the order is stable", () => {
    const base = savedTimelineItems(saved)[0];
    const a = { ...base, id: "b", date: "2026-12-01T00:00:00Z" };
    const b = { ...base, id: "a", date: "2026-12-01T00:00:00Z" };
    expect(mergeTimeline([[a, b]]).map((item) => item.id)).toEqual(["a", "b"]);
  });
});

describe("timelineView", () => {
  it("shows an empty state when there are no records and GitHub returned nothing", () => {
    const view = timelineView({ saved: noSaved, github: { ...idle, result: { ...ok, activity: { ...activity, commits: [], pulls: [], runs: [] } } } });
    expect(view.items).toEqual([]);
    expect(view.emptyMessage).toMatch(/No dated activity yet/);
    expect(view.githubNote).toBeNull();
  });

  it("says no repository is linked and still shows saved records", () => {
    const view = timelineView({ saved, github: { ...idle, result: { state: "no_repository" } } });
    expect(view.githubNote?.text).toMatch(/No repository linked/);
    expect(view.items.length).toBe(7);
    expect(view.items.every((item) => item.source === "saved")).toBe(true);
    expect(view.emptyMessage).toBeNull();
  });

  it("reports a GitHub error and keeps saved records", () => {
    const view = timelineView({ saved, github: { ...idle, error: "GitHub rate limit reached." } });
    expect(view.githubNote).toEqual({ tone: "alert", text: "GitHub activity could not be loaded: GitHub rate limit reached." });
    expect(view.items.length).toBe(7);
  });

  it("reports a saved-records error without inventing saved items", () => {
    const view = timelineView({ saved, savedError: "Workspace could not be loaded.", github: { ...idle, result: ok } });
    expect(view.savedNote?.tone).toBe("alert");
    expect(view.items.every((item) => item.source === "github")).toBe(true);
  });

  it("shows a loading note and no empty state while GitHub is loading", () => {
    const view = timelineView({ saved: noSaved, github: { result: null, error: "", loading: true } });
    expect(view.githubNote).toEqual({ tone: "status", text: "Loading GitHub activity…" });
    expect(view.emptyMessage).toBeNull();
  });

  it("explains unsupported and unconfigured GitHub states", () => {
    expect(timelineView({ saved: noSaved, github: { ...idle, result: { state: "unsupported_repository", repositoryUrl: "https://gitlab.com/x/y" } } }).githubNote?.text).toMatch(/not a supported GitHub URL/);
    expect(timelineView({ saved: noSaved, github: { ...idle, result: { state: "not_configured" } } }).githubNote?.text).toMatch(/not configured/);
  });
});

describe("timeline labels", () => {
  it("uses the short note type names and the shared date format", async () => {
    const { savedTimelineItems, timelineKindLabel, formatTimelineDate } = await import("./timeline");
    expect([timelineKindLabel.day, timelineKindLabel.verification, timelineKindLabel.review]).toEqual(["Dev log", "Verification", "Review"]);
    const [log] = savedTimelineItems({
      tasks: [],
      project_documents: [],
      development_logs: [{ id: "a", title: "Day", created_at: "2026-12-01T10:00:00Z", occurred_on: "2026-12-01", source_url: null }],
    });
    expect(log.detail).toBe("Logged");
    expect(formatTimelineDate("2027-01-08")).toBe("8 Jan 2027");
    expect(formatTimelineDate("not a date")).toBe("Undated");
  });
});
