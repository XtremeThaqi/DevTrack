// Server-only settings for the shared demo account. The values come from
// DEVTRACK_DEMO_EMAIL and DEVTRACK_DEMO_PASSWORD (never NEXT_PUBLIC_), so the
// password is not shipped to the browser even though it is not secret.
// The database refuses credential changes for this account regardless
// (supabase/migrations/202612110005_demo_account_guard.sql); these checks
// only give visitors a clear message first.

export type DemoAccount = { email: string; password: string };

export function demoAccount(): DemoAccount | null {
  const email = process.env.DEVTRACK_DEMO_EMAIL?.trim();
  const password = process.env.DEVTRACK_DEMO_PASSWORD;
  return email && password ? { email, password } : null;
}

export function isDemoEmail(value: unknown): boolean {
  const demo = process.env.DEVTRACK_DEMO_EMAIL?.trim().toLowerCase();
  return Boolean(
    demo && typeof value === "string" && value.trim().toLowerCase() === demo,
  );
}

// The optional Sofra import is hidden unless the operator installed its SQL
// and set DEVTRACK_SOFRA_IMPORT=enabled.
export function isSofraImportEnabled(): boolean {
  return process.env.DEVTRACK_SOFRA_IMPORT === "enabled";
}

export const demoCredentialMessage =
  "The shared demo account's password and email can't be changed.";
