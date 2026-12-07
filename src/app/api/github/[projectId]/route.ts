import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  GitHubError,
  fetchRepositoryActivity,
  parseGitHubRepository,
  type GitHubResult,
} from "@/lib/github";

type Context = { params: Promise<{ projectId: string }> };
const noStore = { "Cache-Control": "private, no-store" };
const fail = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status, headers: noStore });
const ok = (data: GitHubResult) => NextResponse.json({ data }, { headers: noStore });

const upstreamStatus = { unauthorized: 502, not_found: 404, rate_limited: 503, unavailable: 502 } as const;

// Read-only repository activity for one of the signed-in user's projects.
export async function GET(_request: NextRequest, context: Context) {
  const { projectId } = await context.params;
  if (!z.uuid().safeParse(projectId).success) return fail("A valid project ID is required.", 400);
  if (!isSupabaseConfigured()) return fail("Persistence is not configured.", 503);

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return fail("Sign in to continue.", 401);

  // Same ownership rule as the data API: filter by the session's user, and
  // let RLS enforce it again in the database.
  const { data: project, error } = await supabase
    .from("projects")
    .select("id, repository_url")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return fail("Could not load the project.", 500);
  if (!project) return fail("Project not found.", 404);

  const repositoryUrl: string | null = project.repository_url ?? null;
  if (!repositoryUrl) return ok({ state: "no_repository" });
  const repository = parseGitHubRepository(repositoryUrl);
  if (!repository) return ok({ state: "unsupported_repository", repositoryUrl });

  const token = process.env.GITHUB_TOKEN;
  if (!token) return ok({ state: "not_configured" });

  try {
    return ok({ state: "ok", activity: await fetchRepositoryActivity(repository, token) });
  } catch (cause) {
    if (cause instanceof GitHubError) return fail(cause.message, upstreamStatus[cause.kind]);
    return fail("Could not read repository activity.", 502);
  }
}
