import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExternalLink } from "./ui";

describe("ExternalLink", () => {
  it("links http(s) addresses in a new tab without an opener", () => {
    const html = renderToStaticMarkup(<ExternalLink href="https://github.com/o/r/pull/3">PR</ExternalLink>);
    expect(html).toContain('href="https://github.com/o/r/pull/3"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("shows script and data links as plain text, with no href", () => {
    for (const href of ["javascript:alert(1)", " JAVASCRIPT:alert(1)", "data:text/html,<script>alert(1)</script>", "/relative", ""]) {
      const html = renderToStaticMarkup(<ExternalLink href={href}>Evidence</ExternalLink>);
      expect(html, href).toBe("<span>Evidence</span>");
    }
  });

  it("escapes markup in the link text", () => {
    const html = renderToStaticMarkup(<ExternalLink href="https://x.example">{`<img src=x onerror=alert(1)>`}</ExternalLink>);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });
});
