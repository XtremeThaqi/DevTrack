import { describe, expect, it } from "vitest";
import {
  ciStatusLabel,
  isArchitectureDocument,
  isReviewNote,
  isVerificationNote,
  latestCiStatus,
  newVerificationKey,
  verificationKeyPattern,
} from "./verification";

const run = (status: string, conclusion: string | null) => ({ status, conclusion });

describe("latestCiStatus", () => {
  it("reports no evidence when there are no runs", () => {
    expect(latestCiStatus([])).toBe("none");
    expect(ciStatusLabel.none).toBe("No test evidence yet");
  });

  it("passes only when the latest run completed with success", () => {
    expect(latestCiStatus([run("completed", "success"), run("completed", "failure")])).toBe("passed");
    expect(ciStatusLabel.passed).toBe("Latest run passed");
  });

  it("fails when the latest completed run did not succeed, even after earlier passes", () => {
    for (const conclusion of ["failure", "timed_out", "cancelled", "startup_failure", null])
      expect(latestCiStatus([run("completed", conclusion), run("completed", "success")])).toBe("failed");
    expect(ciStatusLabel.failed).toBe("Latest run failed");
  });

  it("is in progress while the latest run has not completed", () => {
    for (const status of ["queued", "in_progress", "waiting", "pending"])
      expect(latestCiStatus([run(status, null), run("completed", "success")])).toBe("in_progress");
    expect(ciStatusLabel.in_progress).toBe("Latest run in progress");
  });
});

describe("verification and review notes", () => {
  const doc = (kind: string, source_key: string | null) => ({ kind, source_key });

  it("keeps verification notes and review notes in separate lists", () => {
    const docs = [
      doc("note", "sofra-verification"),
      doc("note", newVerificationKey("AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA")),
      doc("review", null),
      doc("note", null),
      doc("architecture", "sofra-architecture"),
    ];
    expect(docs.filter(isVerificationNote)).toEqual([docs[0], docs[1]]);
    expect(docs.filter(isReviewNote)).toEqual([docs[2]]);
  });

  it("creates keys the data API accepts", () => {
    const key = newVerificationKey();
    expect(key).toMatch(verificationKeyPattern);
    expect(newVerificationKey()).not.toBe(key);
    expect(verificationKeyPattern.test("sofra-verification")).toBe(false);
    expect(verificationKeyPattern.test("verification:not-a-uuid")).toBe(false);
  });
});

describe("API & Architecture documents", () => {
  const doc = (kind: string, source_key: string | null) => ({ kind, source_key });
  it("is empty when a project only has review and verification notes", () => {
    expect([doc("review", null), doc("note", "sofra-verification"), doc("note", newVerificationKey())].filter(isArchitectureDocument)).toEqual([]);
  });
  it("keeps notes, architecture and API documents", () => {
    const docs = [doc("note", null), doc("architecture", null), doc("api", "sofra-api"), doc("review", null)];
    expect(docs.filter(isArchitectureDocument)).toEqual(docs.slice(0, 3));
  });
});
