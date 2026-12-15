import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { findProjectSection, legacyProjectSections, parseNoteFilter, projectSections } from "./project-sections";

describe("project sections", () => {
  it("has four sections", () => {
    expect(projectSections.map((section) => section.label)).toEqual(["Overview", "Board", "Notes", "Docs"]);
    expect(findProjectSection("board")?.slug).toBe("board");
    expect(findProjectSection("days")).toBeUndefined();
  });

  it("reads only known note filters", () => {
    expect(parseNoteFilter("verification")).toBe("verification");
    expect(parseNoteFilter("review")).toBe("review");
    expect(parseNoteFilter("<script>")).toBe("all");
    expect(parseNoteFilter(null)).toBe("all");
  });

  it("redirects every old section URL to its new section", async () => {
    const redirects = await nextConfig.redirects!();
    expect(redirects).toEqual(
      Object.entries(legacyProjectSections).map(([old, destination]) => ({
        source: `/projects/:projectId/${old}`,
        destination: `/projects/:projectId/${destination}`,
        permanent: true,
      })),
    );
    expect(redirects.map((redirect) => redirect.source)).toEqual([
      "/projects/:projectId/days",
      "/projects/:projectId/tests",
      "/projects/:projectId/architecture",
      "/projects/:projectId/reports",
    ]);
    for (const redirect of redirects) {
      const section = redirect.destination.split("/")[3].split("?")[0];
      expect(findProjectSection(section), redirect.destination).toBeDefined();
    }
  });
});
