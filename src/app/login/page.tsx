import { AuthPanel } from "@/components/auth-panel";
import DemoLogin from "@/components/demo-login";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { safeInternalPath } from "@/lib/safe-path";
import { demoAccount } from "@/lib/demo";

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ next?: string; message?: string }>;
}) {
  if (!isSupabaseConfigured()) return <DemoLogin />;
  const params = await searchParams;
  const next = safeInternalPath(params.next);
  return <AuthPanel next={next} message={params.message} demoAvailable={demoAccount() !== null} />;
}
