import { describe, expect, it } from "vitest";
import { isResource, validateRecord } from "./data-schema";

const projectId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("server mutation validation", () => {
  it("accepts a minimal project and applies safe defaults", () => {
    const parsed = validateRecord("projects", { name: "  DevTrack  " });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toMatchObject({ name: "DevTrack", pinned: false, status: "Unspecified" });
  });

  it("accepts empty form dates and links as null", () => {
    expect(validateRecord("projects", { name: "New", repository_url: null, start_date: null, deadline_at: null }).success).toBe(true);
    expect(validateRecord("milestones", { project_id: projectId, title: "Later", target_date: null }).success).toBe(true);
  });

  it("rejects owner fields and invalid repository links", () => {
    expect(validateRecord("projects", { name: "A", user_id: projectId }).success).toBe(false);
    expect(validateRecord("projects", { name: "A", repository_url: "http://example.com" }).success).toBe(false);
  });

  it("only exposes declared resources", () => {
    expect(isResource("projects")).toBe(true);
    expect(isResource("toString")).toBe(false);
    expect(isResource("auth.users")).toBe(false);
  });

  it("accepts task movement as a partial update", () => {
    const parsed = validateRecord("tasks", { column_name: "Blocked" }, true);
    expect(parsed.success).toBe(true);
    expect(validateRecord("tasks", { column_name: "Invented" }, true).success).toBe(false);
  });

  it("rejects cross-project IDs that are not UUIDs", () => {
    expect(validateRecord("tasks", { project_id: "sofra", title: "Review" }).success).toBe(false);
    expect(validateRecord("milestones", { project_id: "sofra", title: "Review" }).success).toBe(false);
  });

  it("validates milestones and completion timestamps", () => {
    expect(validateRecord("milestones", { project_id: projectId, title: "Day 4", target_date: "2026-12-06" }).success).toBe(true);
    expect(validateRecord("milestones", { completed_at: "2026-11-13T12:00:00.000Z" }, true).success).toBe(true);
    expect(validateRecord("milestones", { completed_at: "yesterday" }, true).success).toBe(false);
  });

  it("keeps implementation and merge evidence distinct", () => {
    expect(validateRecord("development_logs", { project_id: projectId, title: "Day 3", evidence_state: "implemented" }).success).toBe(true);
    expect(validateRecord("development_logs", { project_id: projectId, title: "Day 3", evidence_state: "approved" }).success).toBe(false);
  });

  it("requires report content and rejects forged ownership", () => {
    expect(validateRecord("saved_reports", { project_id: projectId, title: "Report", body_markdown: "" }).success).toBe(false);
    expect(validateRecord("saved_reports", { project_id: projectId, title: "Report", body_markdown: "# Progress", user_id: projectId }).success).toBe(false);
  });

  it("accepts personal settings but rejects unexpected fields", () => {
    expect(validateRecord("user_preferences", { density: "compact", reduce_motion: true, time_zone: "Europe/Pristina" }).success).toBe(true);
    expect(validateRecord("profiles", { display_name: "A", role: "admin" }).success).toBe(false);
  });
});
