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

  it("leaves fields out of a partial update unless the client sent them", () => {
    const archived = validateRecord("projects", { archived_at: "2026-12-11T10:00:00.000Z" }, true);
    expect(archived.success && archived.data).toEqual({ archived_at: "2026-12-11T10:00:00.000Z" });
    const pinned = validateRecord("projects", { pinned: true }, true);
    expect(pinned.success && pinned.data).toEqual({ pinned: true });
    const moved = validateRecord("tasks", { column_name: "Verified", completed_at: null }, true);
    expect(moved.success && moved.data).toEqual({ column_name: "Verified", completed_at: null });
    const completed = validateRecord("milestones", { completed_at: "2026-12-11T10:00:00.000Z" }, true);
    expect(completed.success && completed.data).toEqual({ completed_at: "2026-12-11T10:00:00.000Z" });
    const cleared = validateRecord("projects", { repository_url: "" }, true);
    expect(cleared.success && cleared.data).toEqual({ repository_url: null });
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

  it("explains validation failures in plain words", () => {
    const message = (resource: Parameters<typeof validateRecord>[0], input: unknown, partial = false) => {
      const parsed = validateRecord(resource, input, partial);
      return parsed.success ? null : parsed.error.issues[0]?.message;
    };
    expect(message("projects", { name: "   " })).toBe("Enter a project name.");
    expect(message("projects", { name: "A", repository_url: "http://example.com/repo" })).toBe("Enter a full link that starts with https://.");
    expect(message("tasks", { project_id: projectId, title: "  " })).toBe("Enter a title.");
    expect(message("saved_reports", { project_id: projectId, title: "R", body_markdown: " \n " })).toBe("Write the report before saving.");
    expect(message("user_preferences", { time_zone: "Not/AZone" }, true)).toBe("Enter a valid time zone, such as Europe/Pristina.");
    expect(validateRecord("user_preferences", { time_zone: "UTC" }, true).success).toBe(true);
    const report = validateRecord("saved_reports", { project_id: projectId, title: "R", body_markdown: "# Week\n" });
    expect(report.success && report.data.body_markdown).toBe("# Week\n");
  });
});
