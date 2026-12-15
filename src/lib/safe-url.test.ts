import { describe, expect, it } from "vitest";
import { safeExternalHref } from "./safe-url";

describe("safeExternalHref", () => {
  it("keeps absolute http and https links", () => {
    expect(safeExternalHref("https://github.com/o/r/pull/3")).toBe("https://github.com/o/r/pull/3");
    expect(safeExternalHref("http://example.com/a?b=1#c")).toBe("http://example.com/a?b=1#c");
  });

  it("refuses script, data and other non-web schemes in any spelling", () => {
    for (const value of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "\u0001javascript:alert(1)",
      "jav&#x09;ascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "DATA:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      "vbscript:msgbox(1)",
      "blob:https://devtrack.example/uuid",
      "file:///etc/passwd",
      "ftp://example.com/x",
    ]) expect(safeExternalHref(value), value).toBeNull();
  });

  it("refuses relative, malformed, credentialed and non-string values", () => {
    for (const value of [
      "",
      "/projects",
      "//evil.example/x",
      "github.com/o/r",
      "https://",
      "https://user:pass@example.com/",
      "https://user@example.com/",
      null,
      undefined,
      42,
      { href: "https://example.com" },
    ]) expect(safeExternalHref(value), String(value)).toBeNull();
  });
});
