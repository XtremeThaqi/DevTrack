import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, createNonce, staticSecurityHeaders } from "./security-headers";

const directives = (policy: string) =>
  Object.fromEntries(policy.split("; ").map((part) => { const [name, ...values] = part.split(" "); return [name, values]; }));

describe("contentSecurityPolicy", () => {
  it("allows only nonce scripts, the page's own origin and no framing", () => {
    const policy = directives(contentSecurityPolicy("abc123"));
    expect(policy["default-src"]).toEqual(["'self'"]);
    expect(policy["script-src"]).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"]);
    expect(policy["style-src"]).toEqual(["'self'", "'nonce-abc123'"]);
    expect(policy["connect-src"]).toEqual(["'self'"]);
    expect(policy["object-src"]).toEqual(["'none'"]);
    expect(policy["base-uri"]).toEqual(["'none'"]);
    expect(policy["frame-ancestors"]).toEqual(["'none'"]);
    expect(policy["form-action"]).toEqual(["'self'"]);
    expect(policy["upgrade-insecure-requests"]).toBeUndefined();
  });

  it("never allows inline or eval scripts in production", () => {
    const policy = contentSecurityPolicy("n", { https: true });
    expect(policy).not.toContain("unsafe-eval");
    expect(directives(policy)["script-src"]).not.toContain("'unsafe-inline'");
    expect(directives(policy)["style-src"]).not.toContain("'unsafe-inline'");
    expect(directives(policy)["upgrade-insecure-requests"]).toEqual([]);
  });

  it("adds eval, overlay styles and the hot-reload socket only in development", () => {
    const policy = directives(contentSecurityPolicy("n", { dev: true }));
    expect(policy["script-src"]).toContain("'unsafe-eval'");
    expect(policy["connect-src"]).toEqual(["'self'", "ws:", "wss:"]);
    expect(policy["style-src"]).toEqual(["'self'", "'unsafe-inline'"]);
  });
});

describe("createNonce", () => {
  it("returns 128 random bits, base64-encoded, different every time", () => {
    const nonces = new Set(Array.from({ length: 50 }, createNonce));
    expect(nonces.size).toBe(50);
    for (const nonce of nonces) expect(atob(nonce)).toHaveLength(16);
  });
});

describe("staticSecurityHeaders", () => {
  it("denies framing and sniffing and limits referrers and features", () => {
    const headers = Object.fromEntries(staticSecurityHeaders.map(({ key, value }) => [key, value]));
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
  });
});
