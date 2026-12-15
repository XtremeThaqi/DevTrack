"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAppUrl, isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeInternalPath } from "@/lib/safe-path";
import { demoAccount, demoCredentialMessage, isDemoEmail } from "@/lib/demo";

export type AuthActionState = { error?: string; success?: string };
const email = z.email().max(254);
const newPassword = z.string().min(12, "Use at least 12 characters").max(128);

function unavailable(): AuthActionState | null {
  return isSupabaseConfigured() ? null : { error: "Supabase is not configured for this DevTrack installation." };
}

export async function signIn(_state: AuthActionState, data: FormData): Promise<AuthActionState> {
  const missing = unavailable();
  if (missing) return missing;
  const input = z.object({ email, password: z.string().min(1).max(256) }).safeParse({
    email: data.get("email"), password: data.get("password"),
  });
  if (!input.success) return { error: "Enter a valid email and password." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) return { error: "Sign-in failed. Check your credentials and try again." };
  revalidatePath("/", "layout");
  redirect(safeInternalPath(data.get("next")));
}

// Signs into the shared demo account. The credentials stay on the server.
export async function signInDemo(): Promise<AuthActionState> {
  const missing = unavailable();
  if (missing) return missing;
  const demo = demoAccount();
  if (!demo) return { error: "The demo is not available on this installation." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(demo);
  if (error) return { error: "The demo could not be opened. Please try again later." };
  revalidatePath("/", "layout");
  redirect("/");
}

export async function register(_state: AuthActionState, data: FormData): Promise<AuthActionState> {
  const missing = unavailable();
  if (missing) return missing;
  const input = z.object({ email, password: newPassword }).safeParse({
    email: data.get("email"), password: data.get("password"),
  });
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid registration details." };
  if (isDemoEmail(input.data.email)) return { error: "This address belongs to the shared demo. Use Try the demo instead." };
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
  if (isDemoEmail(input.data)) return { error: demoCredentialMessage };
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
  if (isDemoEmail(user.email)) return { error: demoCredentialMessage };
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
