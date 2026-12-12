import { describe, expect, it } from "vitest";
import { boardColumns, seedBoard, seedProjects, sofraFacts, type Project } from "./mock-data";
import { defaultProject, filterProjects, formatCountdown, formatDeadline, localDateKey, makeReport, projectFilterOptions, projectHref, upcomingDeadlines } from "./utils";

describe("supplied snapshot", () => {
  it("keeps only Sofra populated and leaves examples without invented repositories", () => {
    expect(seedProjects.filter((project) => project.kind === "populated").map((project) => project.id)).toEqual(["sofra"]);
    expect(seedProjects.filter((project) => project.kind === "example")).toHaveLength(2);
    expect(seedProjects.filter((project) => project.kind === "example").every((project) => !project.repository && !project.deadline)).toBe(true);
  });

  it("keeps reported testing and merge states distinct", () => {
    expect(sofraFacts.sqlite).toEqual({ tests: 37, assertions: 203 });
    expect(sofraFacts.mariaDb).toEqual({ tests: 37, assertions: 203 });
    expect(sofraFacts.day2Merged).toBe("2026-11-11");
    expect(sofraFacts.prState).toContain("unmerged");
    expect(sofraFacts.reviewState).toBe("Unknown");
  });

  it("has five board columns and no invented verified card", () => {
    expect(boardColumns).toEqual(["Planned", "In Progress", "Blocked", "Verified", "Deferred"]);
    expect(seedBoard.filter((item) => item.column === "Verified")).toHaveLength(0);
  });
});

describe("project utilities", () => {
  it("filters and sorts without mutating the source directory", () => {
    const source = [...seedProjects];
    const result = filterProjects(source, "restaurant", "example", "name");
    expect(result.map((project) => project.id)).toEqual(["blini"]);
    expect(source).toEqual(seedProjects);
    expect(filterProjects(source, "", "all", "pinned")[0].id).toBe("sofra");
  });

  it("keeps archived projects out of the current filter", () => {
    const data = seedProjects.map((project) => project.id === "blini" ? { ...project, archived: true } : project);
    expect(filterProjects(data, "", "all", "name").some((project) => project.id === "blini")).toBe(false);
    expect(filterProjects(data, "", "archived", "name").map((project) => project.id)).toEqual(["blini"]);
  });

  it("encodes project URLs", () => {
    expect(projectHref("project a", "board")).toBe("/projects/project%20a/board");
  });
});

describe("deadline and export", () => {
  it("uses the stated Pristina winter-time instant", () => {
    expect(sofraFacts.deadlineUtc).toBe("2026-12-06T22:59:00Z");
    expect(formatCountdown(Date.parse("2026-12-06T22:59:00Z"))).toBe("Deadline passed");
    expect(formatCountdown(Date.parse("2026-12-05T22:59:00Z"))).toBe("1d 00h remaining");
  });

  it("exports known facts, provenance, and unknown review state", () => {
    const report = makeReport(new Date("2026-11-13T12:00:00Z"));
    expect(report).toContain("2026-11-13T12:00:00.000Z");
    expect(report).toContain("37 tests passed, 203 assertions");
    expect(report).toContain("PR #3 open and unmerged");
    expect(report).toContain("Review state unknown");
    expect(report).toContain("no live GitHub connection");
  });
});

describe("Projects filters", () => {
  const saved = (id: string, extra: Partial<(typeof seedProjects)[number]> = {}) => ({ ...seedProjects[0], id, name: id, kind: "session" as const, archived: false, ...extra });
  const values = (options: { value: string }[]) => options.map((option) => option.value);

  it("drops Examples and Session projects when no saved project matches them", () => {
    const options = projectFilterOptions([saved("a"), saved("b")], true);
    expect(values(options)).toEqual(["all"]);
    expect(options.map((option) => option.label)).not.toContain("Examples");
    expect(options.map((option) => option.label)).not.toContain("Session projects");
  });

  it("offers a kind filter only when it splits real projects, and Archived only when one is archived", () => {
    const options = projectFilterOptions([saved("a"), saved("sofra", { kind: "populated" }), saved("old", { archived: true })], true);
    expect(options).toEqual([
      { value: "all", label: "All current" },
      { value: "populated", label: "Sofra snapshot" },
      { value: "session", label: "Saved projects" },
      { value: "archived", label: "Archived" },
    ]);
    for (const option of options.slice(1))
      expect(filterProjects([saved("a"), saved("sofra", { kind: "populated" }), saved("old", { archived: true })], "", option.value, "name").length).toBeGreaterThan(0);
  });

  it("keeps the preview filters that match the supplied snapshot", () => {
    expect(values(projectFilterOptions(seedProjects, false))).toEqual(["all", "populated", "example"]);
  });
});

describe("formatDeadline", () => {
  it("uses one day-month-year format", () => {
    expect(formatDeadline("2026-12-06")).toBe("6 Dec 2026");
    expect(formatDeadline("2027-01-15T23:59:00+01:00")).toBe("15 Jan 2027");
    expect(sofraFacts.deadlineLabel.startsWith(formatDeadline(sofraFacts.deadlineUtc) ?? "")).toBe(true);
  });

  it("returns null for missing or malformed dates", () => {
    for (const value of [undefined, null, "", "06/12/2026", "2026-13-01"]) expect(formatDeadline(value)).toBeNull();
  });
});

describe("upcomingDeadlines", () => {
  const base = { kind: "session", description: "", pinned: false, archived: false } as const;
  const projects = [
    { ...base, id: "late", name: "Later", status: "Active", deadline: "2027-01-25" },
    { ...base, id: "soon", name: "Soon", status: "Paused", deadline: "2026-12-20" },
    { ...base, id: "today", name: "Today", status: "Active", deadline: "2026-12-11" },
    { ...base, id: "past", name: "Past", status: "Active", deadline: "2026-12-10" },
    { ...base, id: "done", name: "Done", status: "Completed", deadline: "2027-01-01" },
    { ...base, id: "archived", name: "Archived", status: "Active", deadline: "2027-01-02", archived: true },
    { ...base, id: "none", name: "None", status: "Active" },
  ] satisfies Project[];
  it("keeps future and today's deadlines, soonest first, without completed or archived projects", () => {
    expect(upcomingDeadlines(projects, "2026-12-11").map((project) => project.id)).toEqual(["today", "soon", "late"]);
  });
  it("formats the local date as YYYY-MM-DD", () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});

describe("defaultProject", () => {
  const base = { kind: "session", description: "", status: "Active", archived: false } as const;
  const a = { ...base, id: "a", name: "A", pinned: false, updatedAt: "2026-12-10T09:00:00+00:00" };
  const b = { ...base, id: "b", name: "B", pinned: false, updatedAt: "2026-12-11T09:00:00.5+00:00" };
  const pinnedOld = { ...base, id: "p1", name: "P1", pinned: true, updatedAt: "2026-11-01T09:00:00+00:00" };
  const pinnedNew = { ...base, id: "p2", name: "P2", pinned: true, updatedAt: "2026-11-02T09:00:00+00:00" };
  it("opens the pinned project, the most recently updated one if several are pinned", () => {
    expect(defaultProject([a, pinnedOld, b])?.id).toBe("p1");
    expect(defaultProject([pinnedOld, a, pinnedNew, b])?.id).toBe("p2");
  });
  it("falls back to the most recently updated project and skips archived ones", () => {
    expect(defaultProject([a, b])?.id).toBe("b");
    expect(defaultProject([a, { ...b, archived: true }, { ...pinnedNew, archived: true }])?.id).toBe("a");
    expect(defaultProject([])).toBeUndefined();
  });
});
