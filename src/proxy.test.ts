import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({ configured: true, signedIn: false }));
vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => state.configured,
  getSupabasePublicConfig: () => ({ url: "https://example.supabase.co", key: "public-test-key" }),
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims: async () => ({ data: { claims: state.signedIn ? { sub: "user" } : null } }) } }),
}));

import { proxy } from "./proxy";

describe("protected routes", () => {
  beforeEach(() => { state.configured = true; state.signedIn = false; });
  it("redirects an expired or missing session to login", async () => {
    const response = await proxy(new NextRequest("http://localhost:3000/projects/abc/board"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login?next=%2Fprojects%2Fabc%2Fboard");
  });
  it("keeps account recovery and sign-in routes public", async () => {
    expect((await proxy(new NextRequest("http://localhost:3000/login"))).status).toBe(200);
    expect((await proxy(new NextRequest("http://localhost:3000/auth/callback?code=x"))).status).toBe(200);
  });
  it("allows signed-in workspaces and redirects away from login", async () => {
    state.signedIn = true;
    expect((await proxy(new NextRequest("http://localhost:3000/projects"))).status).toBe(200);
    expect((await proxy(new NextRequest("http://localhost:3000/login"))).headers.get("location")).toBe("http://localhost:3000/");
  });
  it("leaves the clearly labeled preview available without configuration", async () => {
    state.configured = false;
    expect((await proxy(new NextRequest("http://localhost:3000/projects"))).status).toBe(200);
  });
});

describe("content security policy", () => {
  const nonceOf = (policy: string | null) => /'nonce-([^']+)'/.exec(policy ?? "")?.[1];
  beforeEach(() => { state.configured = true; state.signedIn = false; });

  it("sends a fresh nonce policy on every response, and forwards it to rendering", async () => {
    state.signedIn = true;
    const first = await proxy(new NextRequest("http://localhost:3000/projects"));
    const second = await proxy(new NextRequest("http://localhost:3000/projects"));
    const policy = first.headers.get("content-security-policy");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(nonceOf(policy)).toBeTruthy();
    expect(nonceOf(policy)).not.toBe(nonceOf(second.headers.get("content-security-policy")));
    // Next.js reads the nonce from the forwarded request header.
    expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
  });

  it("covers redirects, the preview and a client's own CSP header", async () => {
    const redirect = await proxy(new NextRequest("http://localhost:3000/settings"));
    expect(redirect.status).toBe(307);
    expect(nonceOf(redirect.headers.get("content-security-policy"))).toBeTruthy();
    state.configured = false;
    const forged = await proxy(new NextRequest("http://localhost:3000/", {
      headers: { "content-security-policy": "script-src 'nonce-chosen-by-client'" },
    }));
    const policy = forged.headers.get("content-security-policy");
    expect(nonceOf(policy)).not.toBe("chosen-by-client");
    expect(forged.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
  });
});

