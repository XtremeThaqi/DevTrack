import { afterEach, describe, expect, it, vi } from "vitest";
import { getAppUrl, isSupabaseConfigured } from "./config";

afterEach(() => vi.unstubAllEnvs());

describe("DevTrack environment configuration", () => {
  it("keeps the preview mode when project credentials are blank", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(isSupabaseConfigured()).toBe(false);
  });

  it("enables account mode only when both public Supabase values are present", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(isSupabaseConfigured()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    expect(isSupabaseConfigured()).toBe(true);
  });

  it("rejects placeholder values and insecure remote URLs", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://your-project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "your-publishable-key");
    expect(isSupabaseConfigured()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    expect(isSupabaseConfigured()).toBe(false);
  });

  it("requires a safe local or HTTPS app URL for email redirects", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    expect(getAppUrl()).toBe("http://localhost:3000");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://example.com");
    expect(() => getAppUrl()).toThrow();
  });
});
