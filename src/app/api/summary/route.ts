import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { boardColumns, type BoardColumn } from "@/lib/mock-data";

const noStore = { "Cache-Control": "private, no-store" };
const fail = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status, headers: noStore });

export type Summary = { tasks: Record<BoardColumn, number> };

// Home's task numbers in one request: how many of the signed-in user's tasks
// sit in each board column, across all their projects. Counts only, so no
// task rows leave the database, and the page doesn't need the project list
// first. Filtered by the session's user; RLS enforces it again.
export async function GET() {
  if (!isSupabaseConfigured()) return fail("Persistence is not configured.", 503);
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return fail("Sign in to continue.", 401);
  const counts = await Promise.all(
    boardColumns.map((column) =>
      supabase
        .from("tasks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("column_name", column),
    ),
  );
  if (counts.some((result) => result.error)) return fail("Could not load the summary.", 500);
  const tasks = Object.fromEntries(
    boardColumns.map((column, index) => [column, counts[index].count ?? 0]),
  ) as Summary["tasks"];
  return NextResponse.json({ data: { tasks } satisfies Summary }, { headers: noStore });
}
