import type { RunSummary } from "./github";

// Verification notes are project documents tagged with a source key. The
// Sofra snapshot uses "sofra-verification"; verification notes added under Notes use
// "verification:<uuid>", which keeps the (project_id, source_key) pair unique
// without a schema change.
export const VERIFICATION_KEY_PREFIX = "verification:";
export const verificationKeyPattern =
  /^verification:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type DocumentLike = { kind: string; source_key: string | null };

export function isVerificationNote(document: DocumentLike) {
  return (
    document.source_key === "sofra-verification" ||
    Boolean(document.source_key?.startsWith(VERIFICATION_KEY_PREFIX))
  );
}

// Docs lists everything except review and verification notes (those are Notes).
export function isArchitectureDocument(document: DocumentLike) {
  return document.kind !== "review" && !isVerificationNote(document);
}

export function isReviewNote(document: DocumentLike) {
  return document.kind === "review" && !isVerificationNote(document);
}

export function newVerificationKey(uuid: string = crypto.randomUUID()) {
  return `${VERIFICATION_KEY_PREFIX}${uuid.toLowerCase()}`;
}

export type CiStatus = "passed" | "failed" | "in_progress" | "none";

export const ciStatusLabel: Record<CiStatus, string> = {
  passed: "Latest run passed",
  failed: "Latest run failed",
  in_progress: "Latest run in progress",
  none: "No test evidence yet",
};

// GitHub lists runs newest first. Only a completed run that GitHub marks
// "success" counts as passed; any other completed conclusion counts as failed.
export function latestCiStatus(runs: Pick<RunSummary, "status" | "conclusion">[]): CiStatus {
  const latest = runs[0];
  if (!latest) return "none";
  if (latest.status !== "completed") return "in_progress";
  return latest.conclusion === "success" ? "passed" : "failed";
}
