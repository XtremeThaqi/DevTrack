import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  configured: true,
  signOutCalls: [] as unknown[],
  signInCalls: [] as unknown[],
  resetCalls: [] as unknown[],
  updateCalls: [] as unknown[],
  user: null as { email: string } | null,
  signInError: null as { message: string } | null,
}));
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured: () => state.configured, getAppUrl: () => "http://localhost:3000" }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      signOut: async (options?: unknown) => (state.signOutCalls.push(options), { error: null }),
      signInWithPassword: async (input: unknown) => (state.signInCalls.push(input), { error: state.signInError }),
      resetPasswordForEmail: async (email: unknown) => (state.resetCalls.push(email), { error: null }),
      getUser: async () => ({ data: { user: state.user } }),
      updateUser: async (input: unknown) => (state.updateCalls.push(input), { error: null }),
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

import { requestPasswordReset, signInDemo, signOut, updatePassword } from "./actions";

const env = { ...process.env };
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

beforeEach(() => {
  state.configured = true;
  state.signOutCalls = [];
  state.signInCalls = [];
  state.resetCalls = [];
  state.updateCalls = [];
  state.user = null;
  state.signInError = null;
  process.env.DEVTRACK_DEMO_EMAIL = "demo@devtrack.example";
  process.env.DEVTRACK_DEMO_PASSWORD = "public-demo-password";
});
afterEach(() => {
  process.env = { ...env };
});

describe("signOut", () => {
  it("ends only the current browser's session, then returns to /login", async () => {
    await expect(signOut()).rejects.toThrow("redirect:/login");
    expect(state.signOutCalls).toEqual([{ scope: "local" }]);
  });

  it("still returns to /login when Supabase is not configured", async () => {
    state.configured = false;
    await expect(signOut()).rejects.toThrow("redirect:/login");
    expect(state.signOutCalls).toEqual([]);
  });
});

describe("shared demo account", () => {
  it("signs in with the server-side demo credentials and opens Home", async () => {
    await expect(signInDemo()).rejects.toThrow("redirect:/");
    expect(state.signInCalls).toEqual([{ email: "demo@devtrack.example", password: "public-demo-password" }]);
  });

  it("explains when the demo is not configured or sign-in fails", async () => {
    delete process.env.DEVTRACK_DEMO_PASSWORD;
    expect(await signInDemo()).toEqual({ error: "The demo is not available on this installation." });
    process.env.DEVTRACK_DEMO_PASSWORD = "public-demo-password";
    state.signInError = { message: "Invalid login credentials" };
    expect(await signInDemo()).toEqual({ error: "The demo could not be opened. Please try again later." });
  });

  it("refuses a password reset email for the demo address", async () => {
    const result = await requestPasswordReset({}, form({ email: "Demo@DevTrack.example" }));
    expect(result.error).toMatch(/demo account's password and email can't be changed/);
    expect(state.resetCalls).toEqual([]);
  });

  it("refuses a password update while signed in as the demo", async () => {
    state.user = { email: "demo@devtrack.example" };
    const result = await updatePassword({}, form({ password: "a-new-long-password" }));
    expect(result.error).toMatch(/demo account's password and email can't be changed/);
    expect(state.updateCalls).toEqual([]);
  });

  it("still lets other accounts update their password", async () => {
    state.user = { email: "someone@example.org" };
    expect(await updatePassword({}, form({ password: "a-new-long-password" }))).toEqual({ success: "Password updated. You can return to DevTrack." });
    expect(state.updateCalls).toEqual([{ password: "a-new-long-password" }]);
  });
});
