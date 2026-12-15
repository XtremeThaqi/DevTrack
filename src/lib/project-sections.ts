// A project's four sections. The sidebar, the mobile section tabs, the
// command menu and the project route all read this list.
export const projectSections = [
  { key: "overview", label: "Overview", slug: "" },
  { key: "board", label: "Board", slug: "board" },
  { key: "notes", label: "Notes", slug: "notes" },
  { key: "docs", label: "Docs", slug: "docs" },
] as const;
export type ProjectSection = (typeof projectSections)[number];
export type ProjectSectionKey = ProjectSection["key"];

export function findProjectSection(key: string) {
  return projectSections.find((section) => section.key === key);
}

// Notes brings together development days, verification notes and review
// notes; ?type= picks one of them.
export const noteTypes = [
  { value: "all", label: "All notes" },
  { value: "days", label: "Development days" },
  { value: "verification", label: "Verification notes" },
  { value: "review", label: "Review notes" },
] as const;
export type NoteFilter = (typeof noteTypes)[number]["value"];
export type NoteType = Exclude<NoteFilter, "all">;

export function parseNoteFilter(value: string | null | undefined): NoteFilter {
  return noteTypes.some((type) => type.value === value) ? (value as NoteFilter) : "all";
}

// The six sections before they were merged. Old links and bookmarks are
// redirected (next.config.ts) to the section that now holds their content.
export const legacyProjectSections: Record<string, string> = {
  days: "notes?type=days",
  tests: "notes?type=verification",
  architecture: "docs",
  reports: "docs",
};
