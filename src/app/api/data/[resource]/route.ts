import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasTrustedMutationOrigin } from "@/lib/request-origin";
import { isDemoEmail } from "@/lib/demo";
import {
  isLimitedResource,
  maxRequestBytes,
  recordLimit,
  recordLimitErrorCode,
  recordLimitMessage,
} from "@/lib/record-limits";
import {
  isResource,
  projectResources,
  validateRecord,
  type Resource,
} from "@/lib/data-schema";

type Context = { params: Promise<{ resource: string }> };
const noStore = { "Cache-Control": "private, no-store" };
const fail = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status, headers: noStore });

async function session(context: Context) {
  const { resource } = await context.params;
  if (!isResource(resource)) return { error: fail("Unknown resource.", 404) };
  if (!isSupabaseConfigured())
    return { error: fail("Persistence is not configured.", 503) };
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return { error: fail("Sign in to continue.", 401) };
  return { resource, supabase, userId: user.id, demo: isDemoEmail(user.email) };
}

// Reads a JSON body of at most maxRequestBytes, however it is sent, so one
// request cannot make the server buffer an unbounded body.
async function readJson(request: NextRequest): Promise<{ body: unknown } | { error: NextResponse }> {
  const tooLarge = () => ({ error: fail("The request is too large.", 413) });
  if (Number(request.headers.get("content-length") ?? 0) > maxRequestBytes) return tooLarge();
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxRequestBytes) {
      await reader.cancel();
      return tooLarge();
    }
    chunks.push(value);
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
    return { body: JSON.parse(text) as unknown };
  } catch {
    return { error: fail("Invalid JSON.", 400) };
  }
}

async function ownsProject(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  projectId: string,
) {
  const { data } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

function ownerKey(resource: Resource) {
  return resource === "profiles"
    ? "id"
    : resource === "user_preferences"
      ? "user_id"
      : "user_id";
}
function isSingleton(resource: Resource) {
  return resource === "profiles" || resource === "user_preferences";
}

export async function GET(request: NextRequest, context: Context) {
  const auth = await session(context);
  if (auth.error) return auth.error;
  const { resource, supabase, userId } = auth;
  const projectId = request.nextUrl.searchParams.get("project_id");
  if (
    projectResources.includes(resource) &&
    (!projectId || !z.uuid().safeParse(projectId).success)
  )
    return fail("A valid project ID is required.", 400);
  if (
    projectId &&
    projectResources.includes(resource) &&
    !(await ownsProject(supabase, userId, projectId))
  )
    return fail("Project not found.", 404);
  let query = supabase
    .from(resource)
    .select("*")
    .eq(ownerKey(resource), userId);
  if (projectId && projectResources.includes(resource))
    query = query.eq("project_id", projectId);
  if (!isSingleton(resource)) {
    const offset = Number(request.nextUrl.searchParams.get("offset") ?? "0");
    if (!Number.isSafeInteger(offset) || offset < 0)
      return fail("Invalid page offset.", 400);
    query = query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + 499);
  }
  const { data, error } = await query;
  if (error) return fail("Could not load saved data.", 500);
  return NextResponse.json(
    { data: isSingleton(resource) ? (data?.[0] ?? null) : (data ?? []) },
    { headers: noStore },
  );
}

export async function POST(request: NextRequest, context: Context) {
  if (!hasTrustedMutationOrigin(request)) return fail("Cross-origin mutation denied.", 403);
  const auth = await session(context);
  if (auth.error) return auth.error;
  const { resource, supabase, userId, demo } = auth;
  if (isSingleton(resource))
    return fail("Use PATCH for account settings.", 405);
  const read = await readJson(request);
  if ("error" in read) return read.error;
  const parsed = validateRecord(resource, read.body);
  if (!parsed.success)
    return fail(parsed.error.issues[0]?.message ?? "Invalid data.", 400);
  const input = parsed.data;
  if (
    projectResources.includes(resource) &&
    !(await ownsProject(supabase, userId, String(input.project_id)))
  )
    return fail("Project not found.", 404);
  // The database enforces the same limit on every insert; checking first
  // gives a clear message without attempting the write.
  if (isLimitedResource(resource)) {
    const { count, error } = await supabase
      .from(resource)
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    if (error) return fail("Could not save the record.", 500);
    if ((count ?? 0) >= recordLimit(resource, demo))
      return fail(recordLimitMessage(resource, demo), 409);
  }
  const { data, error } = await supabase
    .from(resource)
    .insert({ ...input, user_id: userId })
    .select("*")
    .single();
  if (error?.code === recordLimitErrorCode && isLimitedResource(resource))
    return fail(recordLimitMessage(resource, demo), 409);
  if (error) return fail("Could not save the record.", 500);
  return NextResponse.json({ data }, { status: 201, headers: noStore });
}

export async function PATCH(request: NextRequest, context: Context) {
  if (!hasTrustedMutationOrigin(request)) return fail("Cross-origin mutation denied.", 403);
  const auth = await session(context);
  if (auth.error) return auth.error;
  const { resource, supabase, userId } = auth;
  const id = isSingleton(resource)
    ? userId
    : request.nextUrl.searchParams.get("id");
  if (!id || !z.uuid().safeParse(id).success)
    return fail("A valid record ID is required.", 400);
  const read = await readJson(request);
  if ("error" in read) return read.error;
  const parsed = validateRecord(resource, read.body, true);
  if (!parsed.success)
    return fail(parsed.error.issues[0]?.message ?? "Invalid update.", 400);
  if (!Object.keys(parsed.data).length) return fail("Invalid update.", 400);
  const input = parsed.data;
  if (
    projectResources.includes(resource) &&
    input.project_id &&
    !(await ownsProject(supabase, userId, String(input.project_id)))
  )
    return fail("Project not found.", 404);
  let query = supabase
    .from(resource)
    .update(input)
    .eq(ownerKey(resource), userId);
  query = query.eq(isSingleton(resource) ? ownerKey(resource) : "id", id);
  const { data, error } = await query.select("*").maybeSingle();
  if (error) return fail("Could not update the record.", 500);
  if (!data) return fail("Record not found.", 404);
  return NextResponse.json({ data }, { headers: noStore });
}

export async function DELETE(request: NextRequest, context: Context) {
  if (!hasTrustedMutationOrigin(request)) return fail("Cross-origin mutation denied.", 403);
  const auth = await session(context);
  if (auth.error) return auth.error;
  const { resource, supabase, userId } = auth;
  if (isSingleton(resource))
    return fail("Account records cannot be deleted here.", 405);
  const id = request.nextUrl.searchParams.get("id");
  if (!id || !z.uuid().safeParse(id).success)
    return fail("A valid record ID is required.", 400);
  const { data, error } = await supabase
    .from(resource)
    .delete()
    .eq("user_id", userId)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return fail("Could not delete the record.", 500);
  if (!data) return fail("Record not found.", 404);
  return NextResponse.json({ data: { id } }, { headers: noStore });
}
