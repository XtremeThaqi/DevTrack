import type { Resource } from "./data-schema";

// How many records of each kind one account may keep. The shared demo
// (anyone can sign in to it) gets lower limits. Once applied,
// supabase/proposed/202612150008_record_limits.sql enforces the same numbers
// in the database, so they also hold for requests that skip this app's API;
// keep both in step (src/lib/record-limits.test.ts compares them).
export const recordLimits = {
  projects: { account: 100, demo: 20 },
  tasks: { account: 5000, demo: 300 },
  milestones: { account: 1000, demo: 100 },
  development_logs: { account: 2000, demo: 100 },
  project_documents: { account: 200, demo: 40 },
  saved_reports: { account: 100, demo: 20 },
} as const satisfies Partial<Record<Resource, { account: number; demo: number }>>;

export type LimitedResource = keyof typeof recordLimits;

export function isLimitedResource(resource: Resource): resource is LimitedResource {
  return Object.hasOwn(recordLimits, resource);
}

export function recordLimit(resource: LimitedResource, demo: boolean): number {
  return recordLimits[resource][demo ? "demo" : "account"];
}

const nouns: Record<LimitedResource, string> = {
  projects: "projects",
  tasks: "tasks",
  milestones: "milestones",
  development_logs: "development notes",
  project_documents: "documents",
  saved_reports: "reports",
};

export function recordLimitMessage(resource: LimitedResource, demo: boolean): string {
  const where = demo ? "The shared demo" : "An account";
  return `${where} can keep up to ${recordLimit(resource, demo)} ${nouns[resource]}. Delete one to add another.`;
}

// The database's error code when an insert would pass the limit.
export const recordLimitErrorCode = "54000";

// Largest JSON body the data API reads. The longest record (a 100,000
// character document, every character escaped as \uXXXX) stays under it.
export const maxRequestBytes = 1_000_000;
