import { describe, expect, it } from "vitest";
import { getGitHubSync, githubSyncLabel, projectsSyncNote, recordGitHubSync, type SyncOutcome } from "./github-sync";

const url = "https://github.com/XtremeThaqi/praktika-p2-thaqi";

describe("githubSyncLabel", () => {
  it("keeps 'No live GitHub sync' without a supported repository or outside account mode", () => {
    expect(githubSyncLabel({ configured: true, repositoryUrl: undefined, sync: undefined })).toBe("No live GitHub sync");
    expect(githubSyncLabel({ configured: true, repositoryUrl: "https://gitlab.com/a/b", sync: undefined })).toBe("No live GitHub sync");
    expect(githubSyncLabel({ configured: false, repositoryUrl: url, sync: { state: "ok", fullName: "XtremeThaqi/praktika-p2-thaqi" } })).toBe("No live GitHub sync");
  });

  it("says synced only after a successful fetch of the same repository", () => {
    expect(githubSyncLabel({ configured: true, repositoryUrl: url, sync: { state: "ok", fullName: "XtremeThaqi/praktika-p2-thaqi" } })).toBe("Synced from XtremeThaqi/praktika-p2-thaqi");
    expect(githubSyncLabel({ configured: true, repositoryUrl: url, sync: { state: "ok", fullName: "someone/else" } })).toBe("Linked to XtremeThaqi/praktika-p2-thaqi · not synced yet");
  });

  it("never implies live data before a fetch or after a failed one", () => {
    const pending = githubSyncLabel({ configured: true, repositoryUrl: url, sync: undefined });
    const failed = githubSyncLabel({ configured: true, repositoryUrl: url, sync: { state: "failed" } });
    expect(pending).toBe("Linked to XtremeThaqi/praktika-p2-thaqi · not synced yet");
    expect(failed).toBe("GitHub sync failed · XtremeThaqi/praktika-p2-thaqi");
    for (const label of [pending, failed]) expect(label).not.toMatch(/^Synced/);
  });
});

describe("recordGitHubSync", () => {
  it("keeps the latest outcome per project", () => {
    recordGitHubSync("p1", { state: "ok", fullName: "o/r" });
    recordGitHubSync("p1", { state: "failed" });
    expect(getGitHubSync("p1")).toEqual({ state: "failed" });
    expect(getGitHubSync("p2")).toBeUndefined();
    expect(getGitHubSync(undefined)).toBeUndefined();
  });
});

describe("projectsSyncNote", () => {
  const project = (id: string, repository?: string, archived = false) => ({ id, name: id, repository, archived });
  const none = new Map<string, SyncOutcome>();

  it("says 'No live GitHub sync' when no current project has a supported repository", () => {
    expect(projectsSyncNote([], true, none)).toBe("No live GitHub sync.");
    expect(projectsSyncNote([project("a"), project("b", "https://gitlab.com/a/b"), project("old", url, true)], true, none)).toBe("No live GitHub sync.");
    expect(projectsSyncNote([project("sofra", url)], false, none)).toBe("No live GitHub sync.");
  });

  it("uses the sidebar's synced, not-synced and failed wording per linked project", () => {
    const outcomes = new Map<string, SyncOutcome>([
      ["synced", { state: "ok", fullName: "XtremeThaqi/praktika-p2-thaqi" }],
      ["broken", { state: "failed" }],
    ]);
    const projects = [project("synced", url), project("pending", url), project("broken", url), project("plain")];
    expect(projectsSyncNote(projects, true, outcomes)).toBe(
      "synced: Synced from XtremeThaqi/praktika-p2-thaqi. pending: Linked to XtremeThaqi/praktika-p2-thaqi · not synced yet. broken: GitHub sync failed · XtremeThaqi/praktika-p2-thaqi.",
    );
    for (const item of projects)
      if (item.repository)
        expect(projectsSyncNote(projects, true, outcomes)).toContain(githubSyncLabel({ configured: true, repositoryUrl: item.repository, sync: outcomes.get(item.id) }));
  });
});
