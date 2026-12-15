import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { recordLimit, recordLimitMessage, recordLimits } from "./record-limits";

describe("record limits", () => {
  it("match the database triggers", () => {
    const sql = readFileSync("supabase/migrations/202612150008_record_limits.sql", "utf8");
    const triggers = Object.fromEntries(
      [...sql.matchAll(/before insert on public\.(\w+)\s+for each row execute function private\.enforce_record_limit\('(\d+)', '(\d+)'\)/g)].map(
        ([, table, account, demo]) => [table, { account: Number(account), demo: Number(demo) }],
      ),
    );
    expect(triggers).toEqual(recordLimits);
  });

  it("leave room for the demo's sample data and give the demo less than an account", () => {
    const sample = { projects: 4, tasks: 23, milestones: 8, development_logs: 7, project_documents: 6, saved_reports: 2 };
    for (const [resource, rows] of Object.entries(sample) as [keyof typeof recordLimits, number][]) {
      expect(recordLimit(resource, true)).toBeGreaterThanOrEqual(rows * 4);
      expect(recordLimit(resource, true)).toBeLessThan(recordLimit(resource, false));
    }
  });

  it("explain the limit in plain words", () => {
    expect(recordLimitMessage("development_logs", false)).toBe("An account can keep up to 2000 development notes. Delete one to add another.");
    expect(recordLimitMessage("projects", true)).toBe("The shared demo can keep up to 20 projects. Delete one to add another.");
  });
});
