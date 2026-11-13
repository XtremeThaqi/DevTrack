import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Persistence is not configured." }, { status: 503 });
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const { data, error } = await supabase.rpc("seed_sofra_workspace");
  if (error) return NextResponse.json({ error: "Could not import the Sofra snapshot." }, { status: 500 });
  return NextResponse.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
}
