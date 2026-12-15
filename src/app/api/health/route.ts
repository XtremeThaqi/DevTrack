import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  getSupabasePublicConfig,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

// Public keep-alive for the daily Vercel cron in vercel.json. One cheap read
// counts as activity, so the Supabase Free plan does not pause the project
// after a quiet week. The anonymous role has no privileges on any table, so
// Postgres itself answers "permission denied" (42501). That answer proves the
// database is up, so it counts as healthy; any other error does not. The
// response says only whether the database answered.
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const permissionDenied = "42501";

export async function GET() {
  if (!isSupabaseConfigured())
    return NextResponse.json({ status: "unconfigured" }, { status: 503, headers: noStore });
  try {
    const { url, key } = getSupabasePublicConfig();
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.from("projects").select("id").limit(1);
    if (error && error.code !== permissionDenied) throw error;
    return NextResponse.json({ status: "ok" }, { headers: noStore });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503, headers: noStore });
  }
}
