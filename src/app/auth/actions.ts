"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAppUrl, isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeInternalPath } from "@/lib/safe-path";

export type AuthActionState = { error?: string; success?: string };
const email = z.email().max(254);
const newPassword = z.string().min(12, "Use at least 12 characters").max(128);

function unavailable(): AuthActionState | null {
  return isSupabaseConfigured() ? null : { error: "Supabase is not configured for this DevTrack installation." };
}

export async function signIn(_state: AuthActionState, data: FormData): Promise<AuthActionState> {
  const missing = unavailable();
  if (missing) return missing;
  const input = z.object({ email, password: z.string().min(1) }).safeParse({
    email: data.get("email"), password: data.get("password"),
  });
  if (!input.success) return { error: "Enter a valid email and password." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) return { error: "Sign-in failed. Check your credentials and try again." };
  revalidatePath("/", "layout");
  redirect(safeInternalPath(data.get("next")));
}

export async function register(_state: AuthActionState, data: FormData): Promise<AuthActionState> {
  const missing = unavailable();
  if (missing) return missing;
  const input = z.object({ email, password: newPassword }).safeParse({
    email: data.get("email"), password: data.get("password"),
  });
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid registration details." };
  let redirectUrl: string;
  try { redirectUrl = `${getAppUrl()}/auth/callback`; }
  catch { return { error: "Email redirects are not configured." }; }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signUp({
    ...input.data,
    options: { emailRedirectTo: redirectUrl },
  });
  if (error) return { error: "Registration could not be completed. Check the details and try again." };
  return { success: "Check your email for a confirmation link, if one is required for this address." };
}

export async function requestPasswordReset(_state: AuthActionState, data: FormData): Promise<AuthActionState> {
  const missing = unavailable();
  if (missing) return missing;
  const input = email.safeParse(data.get("email"));
  if (!input.success) return { error: "Enter a valid email address." };
  let redirectUrl: string;
  try { redirectUrl = `${getAppUrl()}/auth/callback?next=/auth/update-password`; }
  catch { return { error: "Email redirects are not configured." }; }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(input.data, { redirectTo: redirectUrl });
  if (error) return { error: "Reset request failed. Please try again later." };
  return { success: "If this address has an account, a reset link will be sent." };
}

export async function updatePassword(_state: AuthActionState, data: FormData): Promise<AuthActionState> {
  const missing = unavailable();
  if (missing) return missing;
  const input = newPassword.safeParse(data.get("password"));
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid password." };
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your recovery session expired. Request a new reset link." };
  const { error } = await supabase.auth.updateUser({ password: input.data });
  if (error) return { error: "Password update failed. Request a new reset link or try again." };
  return { success: "Password updated. You can return to DevTrack." };
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    // "local" ends only this browser's session. The default ("global") would
    // also sign the account out on every other device and browser.
    await supabase.auth.signOut({ scope: "local" });
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
