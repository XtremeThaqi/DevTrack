export type ProjectKind = "populated" | "example" | "session";
export type ProjectStatus = "Unspecified" | "Active" | "Paused" | "Completed";

export interface Project {
  id: string;
  name: string;
  kind: ProjectKind;
  description: string;
  repository?: string;
  stack?: string;
  startDate?: string;
  deadline?: string;
  status: ProjectStatus;
  pinned: boolean;
  archived: boolean;
  sessionEdited?: boolean;
  // ISO time of the last saved change; only for saved projects.
  updatedAt?: string;
}

export const seedProjects: Project[] = [
  {
    id: "sofra",
    name: "Sofra / Project 02",
    kind: "populated",
    description: "Private Sofra development workspace",
    repository: "https://github.com/XtremeThaqi/praktika-p2-thaqi",
    deadline: "2026-12-06",
    status: "Unspecified",
    pinned: true,
    archived: false,
  },
  {
    id: "blini",
    name: "BLINI Restaurant",
    kind: "example",
    description: "Example project · data not imported",
    status: "Unspecified",
    pinned: false,
    archived: false,
  },
  {
    id: "portfolio",
    name: "Personal Portfolio",
    kind: "example",
    description: "Example project · data not imported",
    status: "Unspecified",
    pinned: false,
    archived: false,
  },
];

export const sofraFacts = {
  repository: "XtremeThaqi/praktika-p2-thaqi",
  day2Merged: "2026-11-11",
  day3: "Authentication and authorization implemented",
  pr: "#3",
  prState: "Open · unmerged at last report",
  reviewState: "Unknown",
  testSafetyCommit: "d55c1fe",
  sqlite: { tests: 37, assertions: 203 },
  mariaDb: { tests: 37, assertions: 203 },
  ciPassedJobs: 3,
  deadlineUtc: "2026-12-06T22:59:00Z",
  deadlineLabel: "6 Dec 2026 · 23:59 Europe/Pristina",
} as const;

export type BoardColumn = "Planned" | "In Progress" | "Blocked" | "Verified" | "Deferred";
export const boardColumns: BoardColumn[] = ["Planned", "In Progress", "Blocked", "Verified", "Deferred"];
export interface BoardItem {
  id: string;
  title: string;
  detail: string;
  column: BoardColumn;
  evidence: string;
}
export const seedBoard: BoardItem[] = [
  {
    id: "pr3",
    title: "PR #3 review and merge",
    detail: "Day 3 implementation is complete; pull request remains open.",
    column: "Planned",
    evidence: "Review unknown · unmerged",
  },
  {
    id: "day3",
    title: "Day 3 authentication and authorization",
    detail: "Implemented. The pull request has not merged.",
    column: "In Progress",
    evidence: "Implemented · PR #3 open",
  },
];

export const knownActivity = [
  { id: "day2", title: "Day 2 merged", detail: "Merged on 11 Nov 2026", date: "2026-11-11", icon: "merge" },
  { id: "day3", title: "Day 3 implemented", detail: "Authentication and authorization · PR #3 open", date: null, icon: "code" },
  { id: "safety", title: "Database test-safety fixes", detail: "Commit d55c1fe", date: null, icon: "commit" },
  { id: "ci", title: "Latest reported CI snapshot", detail: "Three GitHub Actions jobs passed", date: null, icon: "check" },
] as const;
