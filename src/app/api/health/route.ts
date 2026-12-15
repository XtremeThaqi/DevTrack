import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  getSupabasePublicConfig,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

// Public keep-alive for the daily Vercel cron in vercel.json. One cheap read
// counts as activity, so the Supabase Free plan does not pause the project
// after a quiet week. As an anonymous caller, row level security returns no
// rows; the response says only whether the database answered.
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  if (!isSupabaseConfigured())
    return NextResponse.json({ status: "unconfigured" }, { status: 503, headers: noStore });
  try {
    const { url, key } = getSupabasePublicConfig();
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase
      .from("projects")
      .select("id", { head: true })
      .limit(1);
    if (error) throw error;
    return NextResponse.json({ status: "ok" }, { headers: noStore });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503, headers: noStore });
  }
}
