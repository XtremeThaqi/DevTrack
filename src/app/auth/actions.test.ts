import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ configured: true, signOutCalls: [] as unknown[] }));
vi.mock("@/lib/supabase/config", () => ({ isSupabaseConfigured: () => state.configured, getAppUrl: () => "http://localhost:3000" }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { signOut: async (options?: unknown) => (state.signOutCalls.push(options), { error: null }) },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

import { signOut } from "./actions";

describe("signOut", () => {
  beforeEach(() => {
    state.configured = true;
    state.signOutCalls = [];
  });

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
