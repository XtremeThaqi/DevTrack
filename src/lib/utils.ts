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

const kindLabels = {
  populated: { account: "Sofra snapshot", preview: "Populated" },
  example: { account: "Examples", preview: "Examples" },
  session: { account: "Saved projects", preview: "Session projects" },
} as const;

// Only filters that match at least one project. A per-kind option appears only
// when the current projects have more than one kind; otherwise it would repeat
// "All current".
export function projectFilterOptions(projects: Project[], configured: boolean) {
  const current = projects.filter((project) => !project.archived);
  const kinds = (Object.keys(kindLabels) as (keyof typeof kindLabels)[]).filter((kind) =>
    current.some((project) => project.kind === kind),
  );
  return [
    { value: "all", label: "All current" },
    ...(kinds.length > 1
      ? kinds.map((kind) => ({ value: kind, label: kindLabels[kind][configured ? "account" : "preview"] }))
      : []),
    ...(projects.some((project) => project.archived) ? [{ value: "archived", label: "Archived" }] : []),
  ];
}

const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// One deadline format everywhere, e.g. "6 Dec 2026", matching the date part of
// the Sofra snapshot label. Deadlines are stored per day, so no time zone math.
export function formatDeadline(value: string | null | undefined): string | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [, year, month, day] = match;
  const monthName = monthNames[Number(month) - 1];
  if (!monthName || Number(day) < 1 || Number(day) > 31) return null;
  return `${Number(day)} ${monthName} ${year}`;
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

// Today's date in the viewer's time zone, as YYYY-MM-DD.
export function localDateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Deadlines still ahead (today counts), soonest first. Archived and
// Completed projects are left out.
export function upcomingDeadlines(projects: Project[], today: string): Project[] {
  return projects
    .filter((project) => !project.archived && project.status !== "Completed" && project.deadline && project.deadline >= today)
    .sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
}

// The project the sidebar opens before one has been chosen: the pinned
// project, else the most recently updated one. Archived projects are skipped;
// with several pinned, the most recently updated pinned project wins.
export function defaultProject(projects: Project[]): Project | undefined {
  const time = (project: Project) => Date.parse(project.updatedAt ?? "") || 0;
  const current = projects.filter((project) => !project.archived);
  const newest = (list: Project[]) => list.reduce<Project | undefined>((best, project) => (!best || time(project) > time(best) ? project : best), undefined);
  return newest(current.filter((project) => project.pinned)) ?? newest(current);
}
