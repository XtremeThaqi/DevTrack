import { sofraFacts, type Project } from "./mock-data";

export const projectHref = (id: string, section?: string) =>
  `/projects/${encodeURIComponent(id)}${section ? `/${section}` : ""}`;

export function formatCountdown(now: number): string {
  const remaining = Date.parse(sofraFacts.deadlineUtc) - now;
  if (remaining <= 0) return "Deadline passed";
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  return `${days}d ${String(hours).padStart(2, "0")}h remaining`;
}

export function filterProjects(projects: Project[], query: string, kind: string, sort: string): Project[] {
  const needle = query.trim().toLocaleLowerCase();
  return projects
    .filter((project) => {
      const kindMatch = kind === "archived"
        ? project.archived
        : !project.archived && (kind === "all" || project.kind === kind);
      const text = [project.name, project.description, project.repository, project.stack].join(" ").toLocaleLowerCase();
      return kindMatch && text.includes(needle);
    })
    .sort((a, b) => sort === "name"
      ? a.name.localeCompare(b.name)
      : Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name));
}

export function makeReport(generatedAt: Date): string {
  return `# DevTrack — Sofra progress snapshot

Generated: ${generatedAt.toISOString()}
Source: supplied project snapshot; no live GitHub connection.

## Delivery
- Day 2 merged on 11 November 2026.
- Day 3 authentication and authorization implemented.
- PR #3 open and unmerged at last report. Review state unknown.
- Commit d55c1fe contains database test-safety fixes.

## Verification
- SQLite: 37 tests passed, 203 assertions.
- Isolated MariaDB: 37 tests passed, 203 assertions.
- Latest reported GitHub Actions: three jobs passed. Job names and run time unavailable.

## Deadline
- 6 December 2026, 23:59 Europe/Pristina.

## Unknowns
- Live repository, PR and CI state; review outcome; endpoint inventory; file inventory; historical trends; task totals.
`;
}
