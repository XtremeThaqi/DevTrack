import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeInternalPath } from "@/lib/safe-path";

export async function GET(request: NextRequest) {
  const destination = new URL("/login", request.url);
  if (!isSupabaseConfigured()) return NextResponse.redirect(destination);
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    destination.searchParams.set("message", "The confirmation link is incomplete or expired.");
    return NextResponse.redirect(destination);
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    destination.searchParams.set("message", "The confirmation link could not be verified.");
    return NextResponse.redirect(destination);
  }
  const next = safeInternalPath(request.nextUrl.searchParams.get("next"));
  destination.pathname = next.split("?")[0];
  destination.search = next.includes("?") ? next.slice(next.indexOf("?")) : "";
  return NextResponse.redirect(destination);
}
