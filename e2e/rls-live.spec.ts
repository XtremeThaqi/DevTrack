import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const config = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  aEmail: process.env.E2E_USER_A_EMAIL,
  aPassword: process.env.E2E_USER_A_PASSWORD,
  bEmail: process.env.E2E_USER_B_EMAIL,
  bPassword: process.env.E2E_USER_B_PASSWORD,
};

test.skip(process.env.E2E_MODE !== "live", "Requires live DevTrack mode.");
test.skip(
  Object.values(config).some((value) => !value),
  "Requires two disposable, confirmed users and the public Supabase configuration.",
);

test("real users are isolated by RLS and project ownership keys", async () => {
  const options = {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  };
  const a = createClient(config.url!, config.key!, options);
  const b = createClient(config.url!, config.key!, options);
  const signedInA = await a.auth.signInWithPassword({
    email: config.aEmail!,
    password: config.aPassword!,
  });
  const signedInB = await b.auth.signInWithPassword({
    email: config.bEmail!,
    password: config.bPassword!,
  });
  expect(signedInA.error).toBeNull();
  expect(signedInB.error).toBeNull();
  const aId = signedInA.data.user?.id;
  const bId = signedInB.data.user?.id;
  expect(aId).toBeTruthy();
  expect(bId).toBeTruthy();
  expect(aId).not.toBe(bId);
  const createdProjects: Array<{ owner: typeof a; id: string }> = [];
  try {
    const marker = crypto.randomUUID().slice(0, 8);
    const aProject = await a
      .from("projects")
      .insert({ user_id: aId!, name: `RLS A ${marker}` })
      .select("id,user_id,name")
      .single();
    expect(aProject.error).toBeNull();
    const aProjectId = aProject.data!.id;
    createdProjects.push({ owner: a, id: aProjectId });
    const aTask = await a
      .from("tasks")
      .insert({
        user_id: aId!,
        project_id: aProjectId,
        title: `RLS task ${marker}`,
      })
      .select("id,user_id,project_id,title")
      .single();
    expect(aTask.error).toBeNull();
    const aTaskId = aTask.data!.id;

    const ownProject = await a
      .from("projects")
      .select("id")
      .eq("id", aProjectId);
    const ownTask = await a.from("tasks").select("id").eq("id", aTaskId);
    expect(ownProject.data).toHaveLength(1);
    expect(ownTask.data).toHaveLength(1);

    const bReadsProject = await b
      .from("projects")
      .select("id")
      .eq("id", aProjectId);
    const bReadsTask = await b.from("tasks").select("id").eq("id", aTaskId);
    expect(bReadsProject.data).toEqual([]);
    expect(bReadsTask.data).toEqual([]);
    const bUpdatesProject = await b
      .from("projects")
      .update({ name: "Forbidden" })
      .eq("id", aProjectId)
      .select("id");
    const bDeletesProject = await b
      .from("projects")
      .delete()
      .eq("id", aProjectId)
      .select("id");
    const bUpdatesTask = await b
      .from("tasks")
      .update({ title: "Forbidden" })
      .eq("id", aTaskId)
      .select("id");
    const bDeletesTask = await b
      .from("tasks")
      .delete()
      .eq("id", aTaskId)
      .select("id");
    expect(bUpdatesProject.data).toEqual([]);
    expect(bDeletesProject.data).toEqual([]);
    expect(bUpdatesTask.data).toEqual([]);
    expect(bDeletesTask.data).toEqual([]);

    const bReassignsProject = await b
      .from("projects")
      .update({ user_id: bId! })
      .eq("id", aProjectId)
      .select("id");
    expect(bReassignsProject.data).toEqual([]);
    const crossOwnerTask = await b
      .from("tasks")
      .insert({
        user_id: bId!,
        project_id: aProjectId,
        title: "Cross-owner task",
      });
    expect(crossOwnerTask.error?.code).toBe("23503");

    const aUnownedProject = await a
      .from("projects")
      .insert({ user_id: aId!, name: `RLS transfer ${marker}` })
      .select("id")
      .single();
    expect(aUnownedProject.error).toBeNull();
    createdProjects.push({ owner: a, id: aUnownedProject.data!.id });
    const aReassignsOwnProject = await a
      .from("projects")
      .update({ user_id: bId! })
      .eq("id", aUnownedProject.data!.id)
      .select("id");
    expect(aReassignsOwnProject.error?.code).toBe("42501");

    const bProject = await b
      .from("projects")
      .insert({ user_id: bId!, name: `RLS B ${marker}` })
      .select("id")
      .single();
    expect(bProject.error).toBeNull();
    createdProjects.push({ owner: b, id: bProject.data!.id });
    const bTask = await b
      .from("tasks")
      .insert({
        user_id: bId!,
        project_id: bProject.data!.id,
        title: `B task ${marker}`,
      })
      .select("id")
      .single();
    expect(bTask.error).toBeNull();
    expect(
      (await b.from("projects").select("id").eq("id", bProject.data!.id)).data,
    ).toHaveLength(1);
    expect(
      (await b.from("tasks").select("id").eq("id", bTask.data!.id)).data,
    ).toHaveLength(1);
    expect(
      (await a.from("projects").select("name").eq("id", aProjectId)).data?.[0]
        ?.name,
    ).toBe(`RLS A ${marker}`);
    expect(
      (await a.from("tasks").select("title").eq("id", aTaskId)).data?.[0]
        ?.title,
    ).toBe(`RLS task ${marker}`);
  } finally {
    for (const project of createdProjects.reverse())
      await project.owner.from("projects").delete().eq("id", project.id);
    await a.auth.signOut();
    await b.auth.signOut();
  }
});
