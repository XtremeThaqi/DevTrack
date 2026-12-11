import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasTrustedMutationOrigin } from "@/lib/request-origin";
import { isDemoEmail, isSofraImportEnabled } from "@/lib/demo";

export async function POST(request: NextRequest) {
  if (!hasTrustedMutationOrigin(request))
    return NextResponse.json(
      { error: "Cross-origin mutation denied." },
      { status: 403 },
    );
  if (!isSupabaseConfigured())
    return NextResponse.json(
      { error: "Persistence is not configured." },
      { status: 503 },
    );
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
  if (!isSofraImportEnabled())
    return NextResponse.json(
      { error: "The optional Sofra import is not enabled." },
      { status: 404 },
    );
  if (isDemoEmail(user.email))
    return NextResponse.json(
      { error: "The shared demo can't import the Sofra snapshot." },
      { status: 403 },
    );
  const { data, error } = await supabase.rpc("seed_sofra_workspace");
  if (error?.code === "PGRST202")
    return NextResponse.json(
      {
        error:
          "The optional Sofra import is not installed for this DevTrack project.",
      },
      { status: 503 },
    );
  if (error)
    return NextResponse.json(
      { error: "Could not import the Sofra snapshot." },
      { status: 500 },
    );
  return NextResponse.json(
    { data },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
