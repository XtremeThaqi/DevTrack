"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { seedProjects, type Project } from "@/lib/mock-data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { dataRequest, listAll } from "@/lib/data-client";
import type { Preferences } from "@/lib/preferences";

export type Appearance = Pick<Preferences, "density" | "reduce_motion">;
const defaultAppearance: Appearance = { density: "compact", reduce_motion: false };
// From /api/account: whether this is the shared demo, and whether the
// optional Sofra import is offered.
export type AccountFlags = { demo: boolean; sofraImport: boolean };
const signedOutFlags: AccountFlags = { demo: false, sofraImport: false };

type ProjectRow = {
  id: string;
  name: string;
  description: string;
  repository_url: string | null;
  stack: string;
  start_date: string | null;
  deadline_at: string | null;
  status: Project["status"];
  pinned: boolean;
  archived_at: string | null;
  source_type: string;
};
function fromRow(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    repository: row.repository_url ?? undefined,
    stack: row.stack,
    startDate: row.start_date ?? undefined,
    deadline: row.deadline_at?.slice(0, 10),
    status: row.status,
    pinned: row.pinned,
    archived: Boolean(row.archived_at),
    kind: row.source_type === "sofra_seed" ? "populated" : "session",
  };
}
function toRow(project: Partial<Project>) {
  return {
    ...(project.name !== undefined && { name: project.name }),
    ...(project.description !== undefined && {
      description: project.description,
    }),
    ...(project.repository !== undefined && {
      repository_url: project.repository || null,
    }),
    ...(project.stack !== undefined && { stack: project.stack }),
    ...(project.startDate !== undefined && {
      start_date: project.startDate || null,
    }),
    ...(project.deadline !== undefined && {
      deadline_at: project.deadline
        ? `${project.deadline}T23:59:00+01:00`
        : null,
    }),
    ...(project.status !== undefined && { status: project.status }),
    ...(project.pinned !== undefined && { pinned: project.pinned }),
    ...(project.archived !== undefined && {
      archived_at: project.archived ? new Date().toISOString() : null,
    }),
  };
}

interface DemoContextValue {
  projects: Project[];
  configured: boolean;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  createProject: (
    project: Omit<Project, "id" | "kind" | "pinned" | "archived">,
  ) => Promise<string>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<void>;
  // Saved density and motion preferences, applied on every page.
  appearance: Appearance;
  setAppearance: (appearance: Appearance) => void;
  account: AccountFlags;
  // Loads the saved appearance and the account flags after sign-in, and
  // resets both on the sign-in screens.
  loadAccount: () => Promise<void>;
  resetAccount: () => void;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const configured = isSupabaseConfigured();
  const [projects, setProjects] = useState<Project[]>(
    configured ? [] : seedProjects,
  );
  const [loading, setLoading] = useState(configured);
  const [error, setError] = useState("");
  const [appearance, setAppearanceState] =
    useState<Appearance>(defaultAppearance);
  const setAppearance = useCallback(
    (next: Appearance) =>
      setAppearanceState((current) =>
        current.density === next.density &&
        current.reduce_motion === next.reduce_motion
          ? current
          : { density: next.density, reduce_motion: next.reduce_motion },
      ),
    [],
  );
  const [account, setAccount] = useState<AccountFlags>(signedOutFlags);
  const loadAccount = useCallback(async () => {
    if (!configured) return;
    const [saved, flags] = await Promise.allSettled([
      dataRequest<Preferences | null>("user_preferences"),
      fetch("/api/account", { cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw new Error("Account details unavailable.");
        return ((await response.json()) as { data: AccountFlags }).data;
      }),
    ]);
    setAppearance(
      saved.status === "fulfilled" && saved.value ? saved.value : defaultAppearance,
    );
    setAccount(flags.status === "fulfilled" ? flags.value : signedOutFlags);
  }, [configured, setAppearance]);
  const resetAccount = useCallback(() => {
    setAppearance(defaultAppearance);
    setAccount(signedOutFlags);
  }, [setAppearance]);
  useEffect(() => {
    document.body.classList.toggle(
      "density-comfortable",
      appearance.density === "comfortable",
    );
    document.body.classList.toggle("motion-off", appearance.reduce_motion);
  }, [appearance]);
  const refresh = useCallback(async () => {
    if (!configured) return;
    setLoading(true);
    setError("");
    try {
      setProjects((await listAll<ProjectRow>("projects")).map(fromRow));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Projects could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, [configured]);
  useEffect(() => {
    if (configured) void Promise.resolve().then(refresh);
  }, [configured, refresh]);
  const value = useMemo<DemoContextValue>(
    () => ({
      projects,
      configured,
      loading,
      error,
      refresh,
      appearance,
      setAppearance,
      account,
      loadAccount,
      resetAccount,
      createProject: async (input) => {
        if (configured) {
          const row = await dataRequest<ProjectRow>(
            "projects",
            "POST",
            toRow(input),
          );
          setProjects((current) => [...current, fromRow(row)]);
          return row.id;
        }
        const id = `session-${crypto.randomUUID()}`;
        setProjects((current) => [
          ...current,
          { ...input, id, kind: "session", pinned: false, archived: false },
        ]);
        return id;
      },
      updateProject: async (id, patch) => {
        if (configured) {
          const row = await dataRequest<ProjectRow>(
            "projects",
            "PATCH",
            toRow(patch),
            { id },
          );
          setProjects((current) =>
            current.map((project) =>
              project.id === id ? fromRow(row) : project,
            ),
          );
          return;
        }
        setProjects((current) =>
          current.map((project) =>
            project.id === id ? { ...project, ...patch } : project,
          ),
        );
      },
    }),
    [
      projects,
      configured,
      loading,
      error,
      refresh,
      appearance,
      setAppearance,
      account,
      loadAccount,
      resetAccount,
    ],
  );

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo() {
  const value = useContext(DemoContext);
  if (!value) throw new Error("useDemo must be used inside DemoProvider");
  return value;
}
