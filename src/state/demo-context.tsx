"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { seedProjects, type Project } from "@/lib/mock-data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { dataRequest, listAll } from "@/lib/data-client";
import type { Preferences } from "@/lib/preferences";

export type Appearance = Pick<Preferences, "density" | "reduce_motion">;
const defaultAppearance: Appearance = { density: "compact", reduce_motion: false };
// From /api/account: whether this is the shared demo, whether the optional
// Sofra import is offered, and whether the server can read GitHub (it has a
// GITHUB_TOKEN). Without GitHub access, no GitHub panel is shown.
export type AccountFlags = { demo: boolean; sofraImport: boolean; github: boolean };
const signedOutFlags: AccountFlags = { demo: false, sofraImport: false, github: false };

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
  updated_at?: string;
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
    updatedAt: row.updated_at,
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
  // True until the signed-in project list has been fetched (or has failed).
  // Pages show placeholders, never empty states, while it is true.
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
  // Loads the saved appearance and the account flags after sign-in. On the
  // sign-in screens, resetAccount drops them and the project list, so the
  // next account starts from a loading state rather than stale or empty data.
  loadAccount: () => Promise<void>;
  resetAccount: () => void;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const configured = isSupabaseConfigured();
  const [projects, setProjects] = useState<Project[]>(
    configured ? [] : seedProjects,
  );
  // idle: nothing fetched for this visit yet; ready: the list is current.
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">(
    configured ? "idle" : "ready",
  );
  const loading = status === "idle" || status === "loading";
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
    // Each is applied as soon as it arrives, so the shared-demo labels don't
    // wait for the saved preferences.
    await Promise.all([
      dataRequest<Preferences | null>("user_preferences")
        .then((saved) => setAppearance(saved ?? defaultAppearance))
        .catch(() => setAppearance(defaultAppearance)),
      fetch("/api/account", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("Account details unavailable.");
          setAccount(((await response.json()) as { data: AccountFlags }).data);
        })
        .catch(() => setAccount(signedOutFlags)),
    ]);
  }, [configured, setAppearance]);
  // Numbers each project-list request. Only the newest one's answer is used,
  // so a slow, older response can't replace newer data, and an answer that
  // arrives after sign-out is dropped.
  const listRequest = useRef(0);
  const listPending = useRef(false);
  const resetAccount = useCallback(() => {
    setAppearance(defaultAppearance);
    setAccount(signedOutFlags);
    if (!configured) return;
    listRequest.current += 1;
    listPending.current = false;
    setProjects([]);
    setError("");
    setStatus("idle");
  }, [configured, setAppearance]);
  useEffect(() => {
    document.body.classList.toggle(
      "density-comfortable",
      appearance.density === "comfortable",
    );
    document.body.classList.toggle("motion-off", appearance.reduce_motion);
  }, [appearance]);
  // Called by the app shell when a signed-in page opens. A list that is
  // already shown stays on screen while it is fetched again.
  const refresh = useCallback(async () => {
    if (!configured) return;
    const request = ++listRequest.current;
    listPending.current = true;
    setStatus((current) => (current === "ready" ? current : "loading"));
    setError("");
    try {
      const rows = await listAll<ProjectRow>("projects");
      if (request !== listRequest.current) return;
      setProjects(rows.map(fromRow));
      setStatus("ready");
    } catch (cause) {
      if (request !== listRequest.current) return;
      setError(
        cause instanceof Error
          ? cause.message
          : "Projects could not be loaded.",
      );
      setStatus("error");
    } finally {
      if (request === listRequest.current) listPending.current = false;
    }
  }, [configured]);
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
          // A list requested before this create won't include it: fetch it
          // again, which also makes the older answer be ignored.
          if (listPending.current) void refresh();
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
          if (listPending.current) void refresh();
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
