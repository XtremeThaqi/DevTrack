import { describe, expect, it } from "vitest";
import { safeInternalPath } from "./safe-path";

describe("authentication return paths", () => {
  it("keeps local routes and query strings", () => {
    expect(safeInternalPath("/projects/abc?tab=board")).toBe("/projects/abc?tab=board");
  });
  it("rejects external, protocol-relative and malformed paths", () => {
    for (const value of ["https://evil.example", "//evil.example", "/\\evil.example", "\n/projects", null]) {
      expect(safeInternalPath(value)).toBe("/");
    }
  });
});
