import { describe, expect, it } from "vitest";
import { boardColumns, seedBoard, seedProjects, sofraFacts } from "./mock-data";
import { filterProjects, formatCountdown, makeReport, projectHref } from "./utils";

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
