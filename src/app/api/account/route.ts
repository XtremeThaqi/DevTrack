import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDemoEmail, isSofraImportEnabled } from "@/lib/demo";

const noStore = { "Cache-Control": "private, no-store" };

// What the signed-in client may show: whether this is the shared demo,
// whether the optional Sofra import is offered, and whether GitHub activity
// can be read (a GITHUB_TOKEN is set; the token itself never leaves the
// server). No address is returned.
export async function GET() {
  if (!isSupabaseConfigured())
    return NextResponse.json({ error: "Persistence is not configured." }, { status: 503, headers: noStore });
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401, headers: noStore });
  const demo = isDemoEmail(user.email);
  return NextResponse.json(
    { data: { demo, sofraImport: isSofraImportEnabled() && !demo, github: Boolean(process.env.GITHUB_TOKEN) } },
    { headers: noStore },
  );
}
